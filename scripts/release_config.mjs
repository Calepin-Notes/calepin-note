// Settings of `pnpm release` for this repository (scripts/release.mjs is shared
// by several repositories and is not edited here).

import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

import { compareVersions, latestVersion } from './release.mjs'

/** Pages of the legal notice, published in the image (docs/deploy.md §3). */
export const LEGAL_NOTICE_FILES = ['web/src/legal/fr/notice.md', 'web/src/legal/en/notice.md']

/** Placeholders left in a legal page (`[à compléter]`, `[… to be completed]`). */
export function legalPlaceholders(markdown) {
  return [...markdown.matchAll(/\[[^\]\n]*(?:à compléter|to be completed)[^\]\n]*\]/g)].map(([text]) => text)
}

/** Problem to report before a release, null when the legal notice is filled in. */
export function checkLegalNotice({ show }) {
  const unfinished = LEGAL_NOTICE_FILES.filter((file) => legalPlaceholders(show(file)).length > 0)
  if (unfinished.length === 0) return null
  return `The legal notice still holds placeholders (${unfinished.join(', ')}): fill it in through a pull request first.`
}

/** Texts of "What's new" in the app, one entry per release (SPEC §8.9). */
export const WHATS_NEW_FILE = 'web/src/whats_new/releases.ts'

/** Versions of the entries of WHATS_NEW_FILE. */
export function whatsNewVersions(source) {
  return [...source.matchAll(/^\s*version: '(\d+\.\d+\.\d+)',$/gm)].map(([, version]) => version)
}

function originTags() {
  const cwd = fileURLToPath(new URL('..', import.meta.url))
  return execFileSync('git', ['ls-remote', '--tags', '--refs', 'origin', 'refs/tags/v*'], { cwd, encoding: 'utf8' })
    .split('\n')
    .map((line) => line.replace(/^.*refs\/tags\//, ''))
}

/** Problem to report before a release, null when the app has news newer than the latest release. */
export function checkWhatsNew({ show, tags = originTags }) {
  const latest = latestVersion(tags())
  const versions = whatsNewVersions(show(WHATS_NEW_FILE))
  if (versions.some((version) => !latest || compareVersions(version, latest) > 0)) return null
  return `Nothing tells the users what is new since ${latest ? `v${latest}` : 'the start'}: add an entry to ${WHATS_NEW_FILE} through a pull request first.`
}

export default {
  /** Language of the notes of the GitHub release. */
  locale: 'en',
  /** What the tag starts, shown before the confirmation. */
  effect: 'Pushing the tag builds the image and the macOS app, deploys the server and publishes the release.',
  /** Workflow to follow once the tag is pushed. */
  workflow: 'release.yml',
  /** The workflow publishes the release, with the disk image, once the server is updated. */
  publishRelease: false,
  checks: [
    /** For a server that is not open to the public yet. */
    { skipFlag: '--skip-legal-check', run: checkLegalNotice },
    /** For a release of fixes that announces nothing. */
    { skipFlag: '--skip-whats-new', run: checkWhatsNew },
  ],
}
