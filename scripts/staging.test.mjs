import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  STAGING_PORTS,
  STAGING_ORIGINS,
  stagingOriginsFor,
  parseDotenv,
  stagingOverlay,
  stagingPaths,
  stagingMarkers,
  apiEnvFor,
  adminBuildEnvFor,
  siteBuildEnvFor,
  caddyfileFor,
  planStop,
  devServerRefusal
} from './staging.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')

const ROOT = '/Users/dev/qudito'
const SECRET = 'unit-test-secret'

// ---------------------------------------------------------------------------
// Port block — must collide with nothing else this repo runs.

test('staging ports avoid every other lane the repo uses', () => {
  // dev 4444/5173/4321 · e2e 4446/5175 · captcha lane 4447/4449/5176/5177 ·
  // mailpit's own defaults 1025/8025 (another tool may already run them).
  const taken = [
    4444, 5173, 4321, 4446, 5175, 4447, 4449, 5176, 5177, 1025, 8025
  ]
  const ours = Object.values(STAGING_PORTS)
  assert.equal(
    new Set(ours).size,
    ours.length,
    'staging ports must be distinct'
  )
  for (const p of ours) {
    assert.ok(
      !taken.includes(p),
      `staging port ${p} collides with a known lane`
    )
    assert.ok(Number.isInteger(p) && p > 1024 && p < 65536)
  }
})

test('staging origins are the four subdomain HTTPS origins from #869', () => {
  assert.deepEqual(STAGING_ORIGINS, {
    site: 'https://qudito.localhost',
    admin: 'https://admin.qudito.localhost',
    api: 'https://api.qudito.localhost',
    mailpit: 'https://mailpit.qudito.localhost'
  })
})

test('stagingOriginsFor is STAGING_ORIGINS verbatim on the default front port', () => {
  assert.deepEqual(stagingOriginsFor(stagingOverlay({})), STAGING_ORIGINS)
})

test('stagingOriginsFor adds the port suffix when 443 is overridden (Docker/DDEV machines)', () => {
  const overlay = stagingOverlay({ QUDITO_STAGING_HTTPS_PORT: '8443' })
  assert.deepEqual(stagingOriginsFor(overlay), {
    site: 'https://qudito.localhost:8443',
    admin: 'https://admin.qudito.localhost:8443',
    api: 'https://api.qudito.localhost:8443',
    mailpit: 'https://mailpit.qudito.localhost:8443'
  })
})

test('a front-port override flows into api env, build envs, and Caddyfile together', () => {
  const overlay = stagingOverlay({
    QUDITO_STAGING_HTTPS_PORT: '8443',
    QUDITO_STAGING_HTTP_PORT: '8480'
  })
  const api = apiEnvFor({ root: ROOT, overlay, secret: SECRET })
  assert.equal(api.QUDITO_ADMIN_ORIGIN, 'https://admin.qudito.localhost:8443')
  assert.equal(api.QUDITO_BASE_URL, 'https://api.qudito.localhost:8443')
  const admin = adminBuildEnvFor(overlay)
  assert.equal(admin.VITE_QUDITO_API, 'https://api.qudito.localhost:8443')
  const caddy = caddyfileFor(stagingPaths(ROOT), overlay)
  assert.ok(caddy.includes('https_port 8443'))
  assert.ok(caddy.includes('http_port 8480'))
  // Addresses stay bare hostnames — the global ports decide where they bind.
  assert.ok(caddy.includes('admin.qudito.localhost {'))
})

test('the default Caddyfile sets no port overrides (clean 443/80)', () => {
  const caddy = caddyfileFor(stagingPaths(ROOT), stagingOverlay({}))
  assert.ok(!caddy.includes('https_port'))
  assert.ok(!caddy.includes('http_port'))
})

// ---------------------------------------------------------------------------
// .env parsing

test('parseDotenv reads KEY=VALUE lines, skipping comments and blanks', () => {
  const out = parseDotenv(
    '# comment\n\nFOO=bar\n  BAZ = qux \nQUOTED="a b"\nSINGLE=\'c d\'\n'
  )
  assert.deepEqual(out, {
    FOO: 'bar',
    BAZ: 'qux',
    QUOTED: 'a b',
    SINGLE: 'c d'
  })
})

test('parseDotenv handles CRLF, = in values, and later-wins duplicates', () => {
  const out = parseDotenv('A=1\r\nB=x=y\r\nA=2\r\n')
  assert.deepEqual(out, { A: '2', B: 'x=y' })
})

test('parseDotenv drops malformed keys and lines with no =', () => {
  const out = parseDotenv('not a line\n2BAD=x\n-ALSO=x\nOK=1\n=nokey\n')
  assert.deepEqual(out, { OK: '1' })
})

test('parseDotenv performs no expansion — values are literal', () => {
  const out = parseDotenv('A=$HOME\nB=${A}\n')
  assert.deepEqual(out, { A: '$HOME', B: '${A}' })
})

// ---------------------------------------------------------------------------
// Overlay (defaults < .env)

test('stagingOverlay ships complete zero-secret defaults', () => {
  const o = stagingOverlay({})
  assert.equal(o.QUDITO_EMAIL_ADAPTER, 'smtp')
  assert.equal(o.QUDITO_SMTP_HOST, '127.0.0.1')
  assert.equal(o.QUDITO_SMTP_PORT, String(STAGING_PORTS.smtp))
  assert.equal(o.QUDITO_FORMS_NOTIFY_FROM, 'staging@qudito.localhost')
  // Cloudflare's public always-pass Turnstile test pair (see apps/api/README.md, #868).
  assert.equal(o.QUDITO_CAPTCHA_PROVIDER, 'turnstile')
  assert.equal(o.QUDITO_TURNSTILE_SITE_KEY, '1x00000000000000000000AA')
  assert.equal(o.QUDITO_TURNSTILE_SECRET, '1x0000000000000000000000000000000AA')
  // Never a baked-in auth secret: it is generated per sandbox at start time.
  assert.equal(o.QUDITO_AUTH_SECRET, undefined)
})

// Finding 1 (#884 review, the #815 mechanism): an unvalidated front port from .env would sail
// past preflight (Number('517e') → NaN → lsof error swallowed → "free") and land RAW in the
// origins and the generated Caddyfile — surfacing only after two full production builds baked
// the garbage in. The overlay must refuse loudly, naming the value, before anything runs.
test('stagingOverlay refuses a NaN-typo front port, naming the value', () => {
  assert.throws(
    () => stagingOverlay({ QUDITO_STAGING_HTTPS_PORT: '517e' }),
    /517e/
  )
})

test('stagingOverlay refuses out-of-range front ports', () => {
  assert.throws(() => stagingOverlay({ QUDITO_STAGING_HTTPS_PORT: '0' }), /"0"/)
  assert.throws(
    () => stagingOverlay({ QUDITO_STAGING_HTTP_PORT: '70000' }),
    /70000/
  )
})

test('stagingOverlay refuses injection-shaped front ports before they reach the Caddyfile', () => {
  assert.throws(() =>
    stagingOverlay({ QUDITO_STAGING_HTTPS_PORT: '8443 } malicious {' })
  )
  assert.throws(() =>
    stagingOverlay({ QUDITO_STAGING_HTTP_PORT: '80\n} evil {' })
  )
})

test('stagingOverlay accepts valid overridden front ports', () => {
  const o = stagingOverlay({
    QUDITO_STAGING_HTTPS_PORT: '8443',
    QUDITO_STAGING_HTTP_PORT: '8480'
  })
  assert.equal(o.QUDITO_STAGING_HTTPS_PORT, '8443')
  assert.equal(o.QUDITO_STAGING_HTTP_PORT, '8480')
})

test('stagingOverlay lets .env override any default', () => {
  const o = stagingOverlay({
    QUDITO_SMTP_PORT: '2025',
    QUDITO_CAPTCHA_PROVIDER: ''
  })
  assert.equal(o.QUDITO_SMTP_PORT, '2025')
  assert.equal(o.QUDITO_CAPTCHA_PROVIDER, '')
  assert.equal(o.QUDITO_EMAIL_ADAPTER, 'smtp') // untouched defaults survive
})

// ---------------------------------------------------------------------------
// Paths

test('stagingPaths puts everything under .content-sandbox/staging', () => {
  const p = stagingPaths(ROOT)
  assert.equal(p.sandbox, path.join(ROOT, '.content-sandbox', 'staging'))
  assert.ok(p.runtimeDir.startsWith(p.sandbox))
  assert.ok(p.pidsFile.startsWith(p.runtimeDir))
  assert.ok(p.caddyfile.startsWith(p.runtimeDir))
  assert.ok(p.authSecretFile.startsWith(p.runtimeDir))
  assert.equal(p.adminDist, path.join(ROOT, 'apps', 'admin', 'dist'))
  assert.equal(p.siteDist, path.join(ROOT, 'apps', 'site', 'dist'))
})

// ---------------------------------------------------------------------------
// API env — the prod-posture contract

test('apiEnvFor wires the self-hosted posture: no local mode, prod NODE_ENV', () => {
  const env = apiEnvFor({
    root: ROOT,
    overlay: stagingOverlay({}),
    secret: SECRET
  })
  assert.equal(env.QUDITO_MODE, undefined) // fails closed to self-hosted in config.ts
  assert.equal(env.NODE_ENV, 'production')
  assert.equal(env.QUDITO_AUTH_SECRET, SECRET)
})

test('apiEnvFor wires the cross-origin cookie contract the issue exists for', () => {
  const env = apiEnvFor({
    root: ROOT,
    overlay: stagingOverlay({}),
    secret: SECRET
  })
  assert.equal(env.QUDITO_BASE_URL, STAGING_ORIGINS.api)
  assert.equal(env.QUDITO_ADMIN_ORIGIN, STAGING_ORIGINS.admin)
  // The built site's own origin (forms fetch from site pages) — an explicit
  // allowlist entry, exactly like a real VPS deploy. Never a wildcard.
  assert.equal(env.QUDITO_TRUSTED_ORIGINS, STAGING_ORIGINS.site)
  assert.ok(!JSON.stringify(env).includes('*'), 'no wildcard origins')
})

test('apiEnvFor points the api at the staging sandbox and mailpit', () => {
  const env = apiEnvFor({
    root: ROOT,
    overlay: stagingOverlay({}),
    secret: SECRET
  })
  const sandbox = path.join(ROOT, '.content-sandbox', 'staging')
  assert.equal(env.QUDITO_REPO_DIR, sandbox)
  assert.equal(env.QUDITO_MEDIA_DIR, path.join(sandbox, '.qudito', 'uploads'))
  assert.equal(env.QUDITO_MEDIA_PUBLIC_URL, `${STAGING_ORIGINS.api}/media`)
  assert.equal(env.QUDITO_API_PORT, String(STAGING_PORTS.api))
  assert.equal(env.QUDITO_EMAIL_ADAPTER, 'smtp')
  assert.equal(env.QUDITO_SMTP_HOST, '127.0.0.1')
  assert.equal(env.QUDITO_SMTP_PORT, String(STAGING_PORTS.smtp))
  assert.equal(env.QUDITO_FORMS_NOTIFY_FROM, 'staging@qudito.localhost')
})

test('apiEnvFor carries the site-build env so an admin-triggered Deploy rebuild works', () => {
  const env = apiEnvFor({
    root: ROOT,
    overlay: stagingOverlay({}),
    secret: SECRET
  })
  const sandbox = path.join(ROOT, '.content-sandbox', 'staging')
  assert.equal(env.QUDITO_CONTENT_DIR, path.join(sandbox, 'content'))
  assert.equal(env.QUDITO_SITE_URL, STAGING_ORIGINS.site)
  assert.equal(env.PUBLIC_QUDITO_MEDIA, STAGING_ORIGINS.api)
  assert.equal(env.QUDITO_API_URL, STAGING_ORIGINS.api)
})

test('.env overrides beat every script-owned value (documented contract)', () => {
  const overlay = stagingOverlay({
    QUDITO_ADMIN_ORIGIN: 'https://cms.example.test'
  })
  const env = apiEnvFor({ root: ROOT, overlay, secret: SECRET })
  assert.equal(env.QUDITO_ADMIN_ORIGIN, 'https://cms.example.test')
})

// ---------------------------------------------------------------------------
// Build envs

test('adminBuildEnvFor bakes the staging api/site origins into the SPA build', () => {
  const env = adminBuildEnvFor(stagingOverlay({}))
  assert.equal(env.VITE_QUDITO_API, STAGING_ORIGINS.api)
  assert.equal(env.VITE_QUDITO_SITE, STAGING_ORIGINS.site)
})

test('siteBuildEnvFor wires content dir, urls, and the public captcha pair', () => {
  const env = siteBuildEnvFor({ root: ROOT, overlay: stagingOverlay({}) })
  assert.equal(
    env.QUDITO_CONTENT_DIR,
    path.join(ROOT, '.content-sandbox', 'staging', 'content')
  )
  assert.equal(env.QUDITO_SITE_URL, STAGING_ORIGINS.site)
  assert.equal(env.QUDITO_API_URL, STAGING_ORIGINS.api)
  assert.equal(env.PUBLIC_QUDITO_MEDIA, STAGING_ORIGINS.api)
  assert.equal(env.PUBLIC_QUDITO_API_BASE, STAGING_ORIGINS.api)
  // blocks/contact/contact.astro reads these at build time (apps/site/.env.example).
  assert.equal(env.PUBLIC_CAPTCHA_PROVIDER, 'turnstile')
  assert.equal(env.PUBLIC_CAPTCHA_SITE_KEY, '1x00000000000000000000AA')
})

test('siteBuildEnvFor omits the captcha pair when the provider is disabled', () => {
  const overlay = stagingOverlay({ QUDITO_CAPTCHA_PROVIDER: '' })
  const env = siteBuildEnvFor({ root: ROOT, overlay })
  assert.equal(env.PUBLIC_CAPTCHA_PROVIDER, undefined)
  assert.equal(env.PUBLIC_CAPTCHA_SITE_KEY, undefined)
})

// ---------------------------------------------------------------------------
// Caddyfile generation

test('caddyfileFor emits all four origins with the right upstreams', () => {
  const text = caddyfileFor(stagingPaths(ROOT))
  for (const origin of Object.values(STAGING_ORIGINS)) {
    assert.ok(
      text.includes(origin.replace('https://', '')),
      `missing ${origin}`
    )
  }
  assert.ok(text.includes(`reverse_proxy 127.0.0.1:${STAGING_PORTS.api}`))
  assert.ok(text.includes(`reverse_proxy 127.0.0.1:${STAGING_PORTS.mailpitUi}`))
})

test('caddyfileFor serves the two production builds from their dist dirs', () => {
  const p = stagingPaths(ROOT)
  const text = caddyfileFor(p)
  assert.ok(text.includes(p.siteDist))
  assert.ok(text.includes(p.adminDist))
})

test('caddyfileFor gives ONLY the admin block an SPA fallback', () => {
  const text = caddyfileFor(stagingPaths(ROOT))
  const adminBlock = text.split(/\n(?=\S)/).find((b) => b.startsWith('admin.'))
  const siteBlock = text.split(/\n(?=\S)/).find((b) => b.startsWith('qudito.'))
  assert.ok(adminBlock.includes('try_files {path} /index.html'))
  assert.ok(!siteBlock.includes('try_files'))
})

test('caddyfileFor disables the caddy admin endpoint (no :2019 collisions)', () => {
  const text = caddyfileFor(stagingPaths(ROOT))
  assert.ok(text.includes('admin off'))
  assert.ok(text.includes('local_certs'))
})

// ---------------------------------------------------------------------------
// Stop planning — kills ONLY what it started

const aliveSet = new Set([100, 200])
const commands = {
  100: 'node /opt/homebrew/bin/pnpm --filter @qudito/api start',
  200: '/usr/bin/some-random-reused-pid --daemon'
}
const deps = {
  alive: (pid) => aliveSet.has(pid),
  cmdOf: (pid) => commands[pid] ?? ''
}

test('planStop stops a live pid whose command matches its marker', () => {
  const plan = planStop(
    [{ name: 'api', pid: 100, marker: '@qudito/api' }],
    deps
  )
  assert.deepEqual(
    plan.stop.map((r) => r.pid),
    [100]
  )
  assert.deepEqual(plan.skip, [])
})

test('planStop skips a dead pid instead of erroring', () => {
  const plan = planStop([{ name: 'caddy', pid: 999, marker: 'caddy' }], deps)
  assert.deepEqual(plan.stop, [])
  assert.equal(plan.skip[0].reason, 'not-running')
})

test('planStop refuses a reused pid whose command no longer matches', () => {
  const plan = planStop(
    [{ name: 'api', pid: 200, marker: '@qudito/api' }],
    deps
  )
  assert.deepEqual(plan.stop, [])
  assert.equal(plan.skip[0].reason, 'command-mismatch')
})

// Finding 3c (#884 review): 'caddy'/'mailpit' as markers match ANY caddy/mailpit on a reused
// pid; the spawned command lines already carry sandbox-unique paths, so the markers must too.
test('child markers for caddy and mailpit are sandbox-unique paths, not generic names', () => {
  const p = stagingPaths(ROOT)
  const m = stagingMarkers(p)
  assert.equal(m.caddy, p.caddyfile)
  assert.equal(m.mailpit, p.mailpitDb)
  assert.ok(path.isAbsolute(m.caddy) && m.caddy.startsWith(p.sandbox))
  assert.ok(path.isAbsolute(m.mailpit) && m.mailpit.startsWith(p.sandbox))
})

test("planStop with path-bearing markers refuses another checkout's caddy on a reused pid", () => {
  const ours = stagingPaths(ROOT)
  const theirs = stagingPaths('/Users/dev/other-checkout')
  const plan = planStop(
    [{ name: 'caddy', pid: 300, marker: stagingMarkers(ours).caddy }],
    {
      alive: () => true,
      cmdOf: () => `caddy run --config ${theirs.caddyfile} --adapter caddyfile`
    }
  )
  assert.deepEqual(plan.stop, [])
  assert.equal(plan.skip[0].reason, 'command-mismatch')
})

test('planStop never signals pid 1, 0, or negatives, even if recorded', () => {
  const evil = [
    { name: 'a', pid: 1, marker: '' },
    { name: 'b', pid: 0, marker: '' },
    { name: 'c', pid: -5, marker: '' }
  ]
  const plan = planStop(evil, { alive: () => true, cmdOf: () => 'anything' })
  assert.deepEqual(plan.stop, [])
  assert.ok(plan.skip.every((s) => s.reason === 'bad-pid'))
})

// ---------------------------------------------------------------------------
// .env.example stays honest

test('.env.example parses and matches the script defaults exactly', () => {
  const text = readFileSync(path.join(repoRoot, '.env.example'), 'utf8')
  const parsed = parseDotenv(text)
  const defaults = stagingOverlay({})
  // Key-set equality in BOTH directions (#884 review Finding 2): an example var the script
  // never reads would be a lie, and a new script default that never lands in the example
  // would silently undocument itself. QUDITO_AUTH_SECRET is deliberately only a commented line
  // in the example (never a tracked value), so it must appear in NEITHER set.
  assert.deepEqual(
    Object.keys(parsed).sort(),
    Object.keys(defaults).sort(),
    '.env.example keys and stagingDefaults keys drifted apart'
  )
  for (const [key, value] of Object.entries(parsed)) {
    assert.equal(
      value,
      defaults[key],
      `.env.example ${key} drifted from the script default`
    )
  }
  // And the tracked example must never carry an auth secret value.
  assert.equal(parsed.QUDITO_AUTH_SECRET, undefined)
  assert.equal(defaults.QUDITO_AUTH_SECRET, undefined)
})

test('staging refuses to build under a live astro dev, naming the pid and the fix (#1200)', () => {
  assert.equal(
    devServerRefusal('/repo/apps/site', () => null),
    null
  )
  const msg = devServerRefusal('/repo/apps/site', () => 4321)
  assert.match(msg, /pid 4321/)
  assert.match(msg, /pnpm dev:stop/)
})

test('start() runs the astro-dev preflight before it seeds or builds anything (#1200)', () => {
  // start() is the process-touching half (binaries, builds, process.exit), so its ORDER is pinned
  // from the source: the refusal must exist, and precede the first side effect.
  const src = readFileSync(new URL('./staging.mjs', import.meta.url), 'utf8')
  const body = src.slice(src.indexOf('async function start()'))
  const guard = body.indexOf('devServerRefusal(')
  assert.notEqual(guard, -1, 'start() no longer calls devServerRefusal')
  for (const effect of ['seedSandbox(', 'runBuild(', 'launch({'])
    assert.ok(
      guard < body.indexOf(effect),
      `the preflight must run before ${effect}`
    )
})
