// Compiles @qudito/core for npm (#1354). Runs as `prepack`, so `pnpm pack` and `pnpm publish`
// always ship a fresh dist/.
//
// Inside the workspace every package resolves core straight to TS source (`main` ->
// ./src/index.ts; see turbo.json's header), and nothing here changes that. Only the published
// manifest points at dist/, through `publishConfig` in package.json.
//
// Why a script and not a bare `tsc`: the source uses extensionless relative imports
// (`./config/load`), which bundlers and vitest accept but Node's ESM loader rejects. tsc emits
// specifiers as written, so each relative one gets its real file name on the way out.
//
// Tested end to end by packages/core/test/package-build.test.ts, which packs the package and
// imports the result under plain Node.
import { existsSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const pkgDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = path.join(pkgDir, 'src')
const outDir = path.join(pkgDir, 'dist')

// Only pnpm applies publishConfig's main/types/exports. npm would ship a manifest that points at
// src/, which isn't in the package.
if ((process.env.npm_config_user_agent ?? '').startsWith('npm/')) {
  console.error('Pack and publish @qudito/core with pnpm, not npm.')
  process.exit(1)
}

/** The specifier Node needs for a relative import, e.g. './config/load' -> './config/load.js'
 *  and './blocks' -> './blocks/index.js'. Package imports are returned untouched. */
function resolveSpecifier(specifier, sourceFile) {
  if (!/^\.\.?(\/|$)/.test(specifier)) return specifier
  const target = path.resolve(path.dirname(sourceFile), specifier)
  if (existsSync(`${target}.ts`)) return `${specifier}.js`
  if (existsSync(path.join(target, 'index.ts'))) {
    return `${specifier.replace(/\/$/, '')}/index.js`
  }
  throw new Error(
    `${path.relative(pkgDir, sourceFile)}: cannot resolve '${specifier}'`
  )
}

/** Every module specifier literal in a file: import/export ... from, import(), and the
 *  `import('./x').T` types tsc writes into declarations. */
function specifierLiterals(file) {
  const found = []
  const visit = (node) => {
    let literal
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      literal = node.moduleSpecifier
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument)
    ) {
      literal = node.argument.literal
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    ) {
      literal = node.arguments[0]
    }
    if (literal && ts.isStringLiteral(literal)) found.push(literal)
    ts.forEachChild(node, visit)
  }
  visit(file)
  return found
}

function rewriteSpecifiers(outFile, text, sourceFile) {
  const parsed = ts.createSourceFile(
    outFile,
    text,
    ts.ScriptTarget.Latest,
    true
  )
  let result = text
  // Back to front, so earlier positions stay valid.
  for (const literal of specifierLiterals(parsed).reverse()) {
    const start = literal.getStart(parsed) + 1
    const end = literal.getEnd() - 1
    result =
      result.slice(0, start) +
      resolveSpecifier(literal.text, sourceFile) +
      result.slice(end)
  }
  return result
}

const configPath = path.join(pkgDir, 'tsconfig.json')
const { config, error } = ts.readConfigFile(configPath, ts.sys.readFile)
if (error)
  throw new Error(ts.flattenDiagnosticMessageText(error.messageText, '\n'))
const { options } = ts.parseJsonConfigFileContent(config, ts.sys, pkgDir)

rmSync(outDir, { recursive: true, force: true })

// Rooted at the two public entry points, so colocated tests never reach dist/.
const program = ts.createProgram({
  rootNames: ['index.ts', 'node.ts'].map((f) => path.join(srcDir, f)),
  options: {
    ...options,
    noEmit: false,
    noEmitOnError: true,
    rootDir: srcDir,
    outDir
  }
})
const emitted = program.emit(
  undefined,
  (outFile, text, _bom, _onError, sourceFiles) => {
    const source = sourceFiles?.[0]?.fileName
    ts.sys.writeFile(
      outFile,
      source ? rewriteSpecifiers(outFile, text, source) : text
    )
  }
)

const diagnostics = [
  ...ts.getPreEmitDiagnostics(program),
  ...emitted.diagnostics
]
if (diagnostics.length > 0 || emitted.emitSkipped) {
  console.error(
    ts.formatDiagnosticsWithColorAndContext(
      ts.sortAndDeduplicateDiagnostics(diagnostics),
      {
        getCanonicalFileName: (f) => f,
        getCurrentDirectory: () => pkgDir,
        getNewLine: () => '\n'
      }
    )
  )
  process.exit(1)
}
