import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { brand } from '@calepin/shared/brand'
import {
  DEV_PORT,
  DEV_SERVER_URL,
  buildTauriConfig,
  contentSecurityPolicy,
  mainCapability,
  resolveServerUrl,
} from './tauri_config.mjs'

const desktopDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const rootDir = join(desktopDir, '..')
const SERVER = 'https://notes.example.test'
const config = (options = {}) => buildTauriConfig(brand, { serverUrl: SERVER, version: '1.2.3', ...options })

test('targets the production domain of the brand by default', () => {
  assert.equal(resolveServerUrl(brand, { configured: undefined, dev: false }), `https://${brand.domain}`)
  assert.equal(resolveServerUrl(brand, { configured: '  ', dev: false }), `https://${brand.domain}`)
})

test('targets the local server in development', () => {
  assert.equal(resolveServerUrl(brand, { configured: '', dev: true }), DEV_SERVER_URL)
})

test('targets the configured server, as an origin', () => {
  assert.equal(resolveServerUrl(brand, { configured: ' https://notes.example.test/ ', dev: false }), SERVER)
  assert.equal(resolveServerUrl(brand, { configured: 'http://localhost:3333', dev: true }), 'http://localhost:3333')
})

test('refuses a server that is not a plain http(s) origin', () => {
  assert.throws(() => resolveServerUrl(brand, { configured: 'notes.example.test', dev: false }), /not a URL/)
  assert.throws(() => resolveServerUrl(brand, { configured: 'ftp://notes.example.test', dev: false }), /http\(s\)/)
  assert.throws(() => resolveServerUrl(brand, { configured: 'https://notes.example.test/app', dev: false }), /origin/)
  assert.throws(() => resolveServerUrl(brand, { configured: 'https://notes.example.test/?a=1', dev: false }), /origin/)
})

test('names the app, its window and its bundle from the brand file', () => {
  const built = config()

  assert.equal(built.productName, brand.name)
  assert.equal(built.identifier, brand.desktopIdentifier)
  assert.equal(built.version, '1.2.3')
  assert.equal(built.app.windows.length, 1)
  assert.equal(built.app.windows[0].title, brand.name)
})

test('lets the webview reach its server only, and open web links', () => {
  const capability = mainCapability(SERVER)

  assert.deepEqual(capability.windows, ['main'])
  assert.deepEqual(capability.permissions, [
    'core:default',
    { identifier: 'http:default', allow: [{ url: `${SERVER}/*` }] },
    { identifier: 'opener:allow-open-url', allow: [{ url: 'https://*' }, { url: 'http://*' }] },
  ])
  assert.deepEqual(config().app.security.capabilities, [capability])
})

test('keeps the server out of the webview: requests leave through the IPC only', () => {
  const csp = contentSecurityPolicy({ dev: false })

  assert.deepEqual(csp['default-src'], ["'self'"])
  assert.deepEqual(csp['connect-src'], ["'self'", 'ipc:', 'http://ipc.localhost'])
  assert.equal(csp['script-src'].includes("'unsafe-inline'"), false)
  assert.equal(csp['script-src'].includes("'unsafe-eval'"), false)
  assert.deepEqual(config().app.security.csp, csp)
})

test('opens the policy to the web dev server in development only', () => {
  const dev = contentSecurityPolicy({ dev: true })['connect-src']

  assert.ok(dev.includes(`ws://localhost:${DEV_PORT}`))
  assert.ok(dev.includes(`http://localhost:${DEV_PORT}`))
  assert.deepEqual(config({ dev: true }).app.security.csp['connect-src'], dev)
})

test('bundles an ad hoc signed disk image for macOS 12 and later', () => {
  const { bundle } = config()

  assert.deepEqual(bundle.targets, ['dmg'])
  assert.equal(bundle.macOS.signingIdentity, '-')
  assert.equal(bundle.macOS.minimumSystemVersion, '12.0')
})

test('bundles icons that exist', () => {
  for (const icon of config().bundle.icon) {
    assert.ok(existsSync(join(desktopDir, 'src-tauri', icon)), icon)
  }
})

test('builds and serves the web app in desktop mode', () => {
  const { build } = config()
  const webScripts = JSON.parse(readFileSync(join(rootDir, 'web', 'package.json'), 'utf8')).scripts

  assert.equal(build.frontendDist, '../dist')
  assert.equal(build.devUrl, `http://localhost:${DEV_PORT}`)
  assert.equal(build.beforeBuildCommand, 'pnpm --filter web build:desktop')
  assert.equal(build.beforeDevCommand, 'pnpm --filter web dev:desktop')
  assert.match(webScripts['build:desktop'], /--mode desktop/)
  assert.match(webScripts['dev:desktop'], /--mode desktop/)
})

test('keeps the product name out of the Rust project', () => {
  const sources = ['Cargo.toml', 'build.rs', 'src/main.rs', 'src/lib.rs']
    .map((file) => readFileSync(join(desktopDir, 'src-tauri', file), 'utf8'))
    .join('\n')

  assert.equal(sources.includes(brand.name), false)
  assert.equal(sources.toLowerCase().includes(brand.slug), false)
  assert.equal(sources.includes(brand.domain), false)
})

test('builds the installer on demand only, never on a push or a pull request', () => {
  const workflow = readFileSync(join(rootDir, '.github', 'workflows', 'desktop-release.yml'), 'utf8')
  const triggers = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\njobs:'))

  assert.match(triggers, /^\s+workflow_dispatch:/m)
  assert.doesNotMatch(triggers, /^\s+(push|pull_request|pull_request_target|schedule|release):/m)
})
