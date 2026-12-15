#!/usr/bin/env node
// `pnpm --filter desktop icons`: regenerates src-tauri/icons from the logo
// kit tile. Every platform gets the full-bleed tile, except icon.icns (macOS),
// built from the same tile placed on Apple's icon grid (see icon_grid.mjs).

import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { macosGridSvg } from './icon_grid.mjs'

const desktopDir = join(dirname(fileURLToPath(import.meta.url)), '..')
const iconsDir = join(desktopDir, 'src-tauri', 'icons')
const source = join(desktopDir, '..', 'web', 'public', 'favicon.svg')
// Files this app uses; tauri icon also writes Android, iOS and Windows Store ones.
const KEEP = new Set(['32x32.png', '128x128.png', '128x128@2x.png', 'icon.icns', 'icon.ico', 'icon.png', 'tray.png'])

function tauriIcon(input, output) {
  const result = spawnSync('pnpm', ['exec', 'tauri', 'icon', input, '--output', output], {
    cwd: desktopDir,
    stdio: 'inherit',
  })
  if (result.status !== 0) process.exit(result.status ?? 1)
}

tauriIcon(source, iconsDir)
for (const entry of readdirSync(iconsDir)) {
  if (!KEEP.has(entry)) rmSync(join(iconsDir, entry), { recursive: true, force: true })
}

const workDir = mkdtempSync(join(tmpdir(), 'desktop-icons-'))
try {
  const gridSvg = join(workDir, 'macos.svg')
  writeFileSync(gridSvg, macosGridSvg(readFileSync(source, 'utf8')))
  tauriIcon(gridSvg, join(workDir, 'out'))
  copyFileSync(join(workDir, 'out', 'icon.icns'), join(iconsDir, 'icon.icns'))
} finally {
  rmSync(workDir, { recursive: true, force: true })
}
