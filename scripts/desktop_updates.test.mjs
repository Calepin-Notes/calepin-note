import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { writeUpdateFeed } from './desktop_updates.mjs'

const NAMES = {
  MACOS_NAME: 'App-macOS.dmg',
  MACOS_INTEL_NAME: 'App-macOS-Intel.dmg',
  WINDOWS_NAME: 'App-Windows-setup.exe',
  APPIMAGE_NAME: 'App-Linux.AppImage',
}
const PACKAGES = {
  'desktop-macos/macos/My App.app.tar.gz': 'arm archive',
  'desktop-macos/macos/My App.app.tar.gz.sig': 'arm signature\n',
  'desktop-macos-intel/macos/My App.app.tar.gz': 'intel archive',
  'desktop-macos-intel/macos/My App.app.tar.gz.sig': 'intel signature',
  'desktop-windows/My App_1.2.3_x64-setup.exe': 'exe',
  'desktop-windows/My App_1.2.3_x64-setup.exe.sig': 'windows signature',
  'desktop-linux/appimage/My App_1.2.3_amd64.AppImage': 'appimage',
  'desktop-linux/appimage/My App_1.2.3_amd64.AppImage.sig': 'linux signature',
  'desktop-linux/deb/My App_1.2.3_amd64.deb': 'deb',
  'desktop-linux/deb/My App_1.2.3_amd64.deb.sig': 'deb signature',
}

/** Runs the script on `packages`, the installers already under their fixed names. */
function run(t, packages, installerNames = Object.values(NAMES)) {
  const root = mkdtempSync(join(tmpdir(), 'desktop-updates-'))
  t.after(() => rmSync(root, { recursive: true }))
  const downloaded = join(root, 'downloaded')
  const installers = join(root, 'installers')
  mkdirSync(downloaded)
  mkdirSync(installers)
  for (const [path, content] of Object.entries(packages)) {
    mkdirSync(dirname(join(downloaded, path)), { recursive: true })
    writeFileSync(join(downloaded, path), content)
  }
  for (const name of installerNames) writeFileSync(join(installers, name), name)
  const written = writeUpdateFeed({
    downloaded,
    installers,
    version: '1.2.3',
    baseUrl: 'https://example.test/v1.2.3/',
    names: NAMES,
    date: new Date('2026-01-02T03:04:05Z'),
  })
  return { written, installers }
}

const without = (...paths) => Object.fromEntries(Object.entries(PACKAGES).filter(([path]) => !paths.includes(path)))

test('writes the signature and the address of every system that updates itself', (t) => {
  const { written, installers } = run(t, PACKAGES)

  assert.equal(written, true)
  assert.deepEqual(JSON.parse(readFileSync(join(installers, 'latest.json'), 'utf8')), {
    version: '1.2.3',
    pub_date: '2026-01-02T03:04:05.000Z',
    platforms: {
      'darwin-aarch64': { signature: 'arm signature', url: 'https://example.test/v1.2.3/App-macOS.app.tar.gz' },
      'darwin-x86_64': { signature: 'intel signature', url: 'https://example.test/v1.2.3/App-macOS-Intel.app.tar.gz' },
      'windows-x86_64': { signature: 'windows signature', url: 'https://example.test/v1.2.3/App-Windows-setup.exe' },
      'linux-x86_64': { signature: 'linux signature', url: 'https://example.test/v1.2.3/App-Linux.AppImage' },
    },
  })
})

test('publishes the archive of each Mac under a name of its own', (t) => {
  const { installers } = run(t, PACKAGES)

  assert.equal(readFileSync(join(installers, 'App-macOS.app.tar.gz'), 'utf8'), 'arm archive')
  assert.equal(readFileSync(join(installers, 'App-macOS-Intel.app.tar.gz'), 'utf8'), 'intel archive')
})

test('writes nothing for a release built without the signing key', (t) => {
  const unsigned = Object.fromEntries(Object.entries(PACKAGES).filter(([path]) => !/\.(sig|gz)$/.test(path)))

  const { written, installers } = run(t, unsigned)

  assert.equal(written, false)
  assert.deepEqual(readdirSync(installers).sort(), Object.values(NAMES).sort())
})

test('refuses a release where one system is not signed', (t) => {
  assert.throws(
    () => run(t, without('desktop-windows/My App_1.2.3_x64-setup.exe.sig')),
    /desktop-windows: one -setup\.exe\.sig expected, 0 found/
  )
})

test('refuses a package that is not published', (t) => {
  const names = Object.values(NAMES).filter((name) => !name.endsWith('.AppImage'))

  assert.throws(() => run(t, PACKAGES, names), /App-Linux\.AppImage is not among the installers/)
})
