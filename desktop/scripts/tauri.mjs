#!/usr/bin/env node
// `pnpm desktop:dev` and `pnpm desktop:build`: writes the Tauri
// configuration from the brand file (version from APP_VERSION when the
// release workflow sets it), then runs the Tauri CLI with the server URL the
// web build must use.

import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brand } from '@calepin/shared/brand'
import { buildTauriConfig, resolveAppVersion, resolveServerUrl } from './tauri_config.mjs'

const desktopDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const command = process.argv[2]
if (command !== 'dev' && command !== 'build') {
  console.error('Usage: node scripts/tauri.mjs <dev|build> [tauri options]')
  process.exit(1)
}

const dev = command === 'dev'
const packageVersion = JSON.parse(readFileSync(join(desktopDir, 'package.json'), 'utf8')).version
const version = resolveAppVersion({ configured: process.env.APP_VERSION, packageVersion })
const serverUrl = resolveServerUrl(brand, { configured: process.env.VITE_SERVER_URL, dev })
const config = buildTauriConfig(brand, { serverUrl, version, dev })
writeFileSync(join(desktopDir, 'src-tauri', 'tauri.conf.json'), `${JSON.stringify(config, null, 2)}\n`)
console.log(`${brand.name} ${version} (${command}), server: ${serverUrl}`)

const result = spawnSync('pnpm', ['exec', 'tauri', command, ...process.argv.slice(3)], {
  cwd: desktopDir,
  stdio: 'inherit',
  // The web build reads the same URL: the app and its HTTP scope always agree.
  env: { ...process.env, VITE_SERVER_URL: serverUrl },
  shell: process.platform === 'win32',
})
process.exit(result.status ?? 1)
