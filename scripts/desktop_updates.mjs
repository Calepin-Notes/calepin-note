#!/usr/bin/env node
// Update feed of the desktop app (issue #116), written by the release job:
//
//   node scripts/desktop_updates.mjs <downloaded> <installers> <version> <base url>
//
// <downloaded> holds one folder per desktop job (`desktop-macos`…) with its
// packages and their `.sig` signatures; <installers> the files about to be
// published, under their fixed names. The macOS update archives are copied
// there, and `latest.json`, which the app reads
// (desktop/src-tauri/src/updates.rs). Without any signature the release has
// no feed: its apps were built without the signing key.

import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { UPDATE_FEED } from '../desktop/scripts/tauri_config.mjs'

/**
 * What each system updates from: the updater's name for it, the folder of
 * its job, the end of the package's name, the variable of the workflow
 * holding its fixed name. A `.deb` does not update itself: it reads
 * the feed's version alone, found through `linux-x86_64`, to tell its user (issue #284).
 */
const PLATFORMS = [
  { key: 'darwin-aarch64', job: 'desktop-macos', package: '.app.tar.gz', name: 'MACOS_NAME' },
  { key: 'darwin-x86_64', job: 'desktop-macos-intel', package: '.app.tar.gz', name: 'MACOS_INTEL_NAME' },
  { key: 'windows-x86_64', job: 'desktop-windows', package: '-setup.exe', name: 'WINDOWS_NAME' },
  { key: 'linux-x86_64', job: 'desktop-linux', package: '.AppImage', name: 'APPIMAGE_NAME' },
]

/** The files under `folder`, at any depth. */
function filesIn(folder) {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

/** The one file of `files` ending with `ending`. */
function only(files, ending, job) {
  const found = files.filter((file) => file.endsWith(ending))
  if (found.length !== 1) throw new Error(`${job}: one ${ending} expected, ${found.length} found`)
  return found[0]
}

/**
 * Copies the macOS archives and writes the feed; returns whether there is
 * one. `names` maps the variables of `PLATFORMS` to the fixed names.
 */
export function writeUpdateFeed({ downloaded, installers, version, baseUrl, names, date = new Date() }) {
  if (!filesIn(downloaded).some((file) => file.endsWith('.sig'))) return false
  const platforms = {}
  for (const { key, job, package: ending, name } of PLATFORMS) {
    const files = filesIn(join(downloaded, job))
    const signature = readFileSync(only(files, `${ending}.sig`, job), 'utf8').trim()
    const installer = names[name]
    if (!installer) throw new Error(`${name} is not set`)
    // Both Macs' archives have the name of the app: one name each.
    const published = ending === '.app.tar.gz' ? installer.replace(/\.dmg$/, ending) : installer
    if (ending === '.app.tar.gz') copyFileSync(only(files, ending, job), join(installers, published))
    if (!existsSync(join(installers, published))) throw new Error(`${published} is not among the installers`)
    platforms[key] = { signature, url: `${baseUrl.replace(/\/+$/, '')}/${published}` }
  }
  const feed = { version, pub_date: date.toISOString(), platforms }
  writeFileSync(join(installers, UPDATE_FEED), `${JSON.stringify(feed, null, 2)}\n`)
  return true
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [downloaded, installers, version, baseUrl] = process.argv.slice(2)
  if (!baseUrl) {
    console.error(`Usage: node ${basename(process.argv[1])} <downloaded> <installers> <version> <base url>`)
    process.exit(1)
  }
  const written = writeUpdateFeed({ downloaded, installers, version, baseUrl, names: process.env })
  console.log(
    written
      ? `Update feed of version ${version} written.`
      : '::warning::No signed package: installed apps will not update to this release (docs/release.md)'
  )
}
