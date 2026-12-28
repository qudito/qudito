// The published package is a different artifact from the source every other test imports: compiled,
// repointed at dist/ by publishConfig, and loaded by Node without a bundler. So pack it for real
// and use the result the way someone who installed it would.
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

interface PackedManifest {
  version: string
  main: string
  types: string
  exports: Record<string, { types: string; default: string }>
  dependencies: Record<string, string>
  scripts?: Record<string, string>
}

let workDir: string
let installed: string
let manifest: PackedManifest

function run(command: string, args: string[], cwd: string): string {
  return execFileSync(command, args, { cwd, encoding: 'utf8' })
}

// A full compile plus a pack, in a subprocess, on a CI runner that shares its cores.
beforeAll(() => {
  // A throwaway project with the package in its node_modules. It sits under core's own
  // node_modules so the package's dependencies are found by walking up, as they would be in a real
  // install, and so git, eslint and vitest all ignore it.
  const parent = path.join(pkgDir, 'node_modules')
  mkdirSync(parent, { recursive: true })
  workDir = mkdtempSync(path.join(parent, '.package-build-'))
  run('pnpm', ['pack', '--pack-destination', workDir], pkgDir)
  const tarball = readdirSync(workDir).find((f) => f.endsWith('.tgz'))
  if (!tarball) throw new Error('pnpm pack produced no tarball')
  installed = path.join(workDir, 'node_modules', '@qudito', 'core')
  mkdirSync(installed, { recursive: true })
  run(
    'tar',
    ['-xzf', tarball, '-C', installed, '--strip-components=1'],
    workDir
  )
  // The project's own manifest. Without it TypeScript takes core's as the nearest one and resolves
  // '@qudito/core' to this package's source instead of the installed copy.
  writeFileSync(
    path.join(workDir, 'package.json'),
    JSON.stringify({ name: 'consumer', private: true, type: 'module' })
  )
  manifest = JSON.parse(
    readFileSync(path.join(installed, 'package.json'), 'utf8')
  ) as PackedManifest
}, 180_000)

afterAll(() => {
  if (workDir) rmSync(workDir, { recursive: true, force: true })
})

describe('the packed @qudito/core', () => {
  it('ships compiled output, the README and the license, and nothing else', () => {
    expect(readdirSync(installed).sort()).toEqual([
      'LICENSE',
      'README.md',
      'dist',
      'package.json'
    ])
    const dist = readdirSync(path.join(installed, 'dist'), {
      recursive: true,
      encoding: 'utf8'
    })
    expect(dist).toContain('index.js')
    expect(dist.filter((f) => f.includes('.test.'))).toEqual([])
    expect(
      dist.filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'))
    ).toEqual([])
  })

  it('points every entry at a file it contains', () => {
    const entries = [
      manifest.main,
      manifest.types,
      ...Object.values(manifest.exports).flatMap((e) => [e.types, e.default])
    ]
    expect(entries).toHaveLength(6)
    for (const entry of entries) {
      expect(entry).toMatch(/^\.\/dist\//)
      expect(existsSync(path.join(installed, entry)), entry).toBe(true)
    }
  })

  it('runs nothing on install and has no workspace-only dependency', () => {
    const scripts = Object.keys(manifest.scripts ?? {})
    for (const hook of ['preinstall', 'install', 'postinstall', 'prepare']) {
      expect(scripts).not.toContain(hook)
    }
    for (const range of Object.values(manifest.dependencies)) {
      expect(range).not.toMatch(/^workspace:/)
    }
  })

  it('loads and works under plain Node', () => {
    writeFileSync(
      path.join(workDir, 'qudito.config.ts'),
      `import { defineConfig, z } from '@qudito/core'
export default defineConfig({
  collections: [{ name: 'product', fields: z.object({ price: z.number() }) }]
})
`
    )
    writeFileSync(
      path.join(workDir, 'consumer.mjs'),
      `import { markdocToTiptap, tiptapToMarkdoc } from '@qudito/core'
import { loadConfig } from '@qudito/core/node'
const config = await loadConfig(new URL('./qudito.config.ts', import.meta.url).pathname)
console.log(JSON.stringify({
  from: import.meta.resolve('@qudito/core'),
  source: tiptapToMarkdoc(markdocToTiptap('# Hello\\n\\nThis is **Qudito**.\\n')),
  collections: config.collections.map((c) => c.name)
}))
`
    )
    const result = JSON.parse(
      run(process.execPath, ['consumer.mjs'], workDir)
    ) as { from: string; source: string; collections: string[] }
    expect(result.from).toContain(path.join(installed, 'dist', 'index.js'))
    expect(result.source).toBe('# Hello\n\nThis is **Qudito**.\n')
    expect(result.collections).toContain('product')
  }, 30_000)

  it('gives a Node-resolution TypeScript project real types', () => {
    const consumer = path.join(workDir, 'consumer.mts')
    writeFileSync(
      consumer,
      `import { QUDITO_VERSION, defineConfig, markdocToTiptap } from '@qudito/core'
import { loadConfig } from '@qudito/core/node'
export const version: string = QUDITO_VERSION
export const type: string = markdocToTiptap('').type
export const config = defineConfig({ collections: [{ name: 'product' }] })
export const loaded = loadConfig('x')
// Unresolved types would be \`any\`, and these two lines would then stop being errors.
// @ts-expect-error a version is a string
export const wrongVersion: number = QUDITO_VERSION
// @ts-expect-error a collection needs a name
export const wrongConfig = defineConfig({ collections: [{}] })
`
    )
    const program = ts.createProgram([consumer], {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      strict: true,
      noEmit: true,
      types: ['node']
    })
    const files = program.getSourceFiles().map((f) => f.fileName)
    expect(files).toContain(path.join(installed, 'dist', 'index.d.ts'))
    expect(files).not.toContain(path.join(pkgDir, 'src', 'index.ts'))
    // Declarations are checked too (no skipLibCheck), but only this package's own: a problem in a
    // dependency's types is not ours to fail on.
    const problems = ts
      .getPreEmitDiagnostics(program)
      .filter((d) => !d.file || d.file.fileName.startsWith(workDir))
      .map(
        (d) =>
          `${d.file ? path.relative(workDir, d.file.fileName) : ''}: ${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`
      )
    expect(problems).toEqual([])
  }, 60_000)
})
