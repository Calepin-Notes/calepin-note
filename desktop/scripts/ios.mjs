#!/usr/bin/env node
// `pnpm mobile:ios <dev|run|open>` (macOS): writes the Tauri configuration of
// the phone app from the brand file, creates the Xcode project the first time
// (src-tauri/gen/apple, generated and not versioned), then runs the Tauri CLI.

import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { brand, logoTileColor } from '@calepin/shared/brand'
import { iosCommand } from './ios_command.mjs'
import { buildMobileTauriConfig, resolveAppVersion, resolveServerUrl } from './tauri_config.mjs'

const desktopDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const appleDir = join(desktopDir, 'src-tauri', 'gen', 'apple')
const appIcons = join(appleDir, 'Assets.xcassets', 'AppIcon.appiconset')

const command = iosCommand(process.argv[2], process.argv.slice(3), process.platform)
if (command.error) {
  console.error(command.error)
  process.exit(1)
}

const { dev, args } = command
const packageVersion = JSON.parse(readFileSync(join(desktopDir, 'package.json'), 'utf8')).version
const version = resolveAppVersion({ configured: process.env.APP_VERSION, packageVersion })
const serverUrl = resolveServerUrl(brand, { configured: process.env.VITE_SERVER_URL, dev })
const config = buildMobileTauriConfig(brand, { serverUrl, version, dev })
writeFileSync(join(desktopDir, 'src-tauri', 'tauri.conf.json'), `${JSON.stringify(config, null, 2)}\n`)
console.log(`${brand.name} ${version} for iOS, server: ${serverUrl}`)

/** Through the `tauri` script: the Xcode project calls the CLI back the same way. */
function tauri(tauriArgs) {
  const result = spawnSync('pnpm', ['tauri', ...tauriArgs], {
    cwd: desktopDir,
    stdio: 'inherit',
    env: { ...process.env, VITE_SERVER_URL: serverUrl },
  })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

if (!existsSync(appleDir)) {
  tauri(['ios', 'init'])
  // The logo kit tile instead of Tauri's icon; iOS wants no transparent
  // corner, so they take the color of the tile.
  const workDir = mkdtempSync(join(tmpdir(), 'ios-icons-'))
  try {
    const source = join(desktopDir, '..', 'web', 'public', 'favicon.svg')
    tauri(['icon', source, '--output', workDir, '--ios-color', logoTileColor])
    for (const file of readdirSync(join(workDir, 'ios'))) {
      copyFileSync(join(workDir, 'ios', file), join(appIcons, file))
    }
  } finally {
    rmSync(workDir, { recursive: true, force: true })
  }
}

tauri(args)
