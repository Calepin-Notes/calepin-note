#!/usr/bin/env node
// `pnpm release <version|patch|minor|major>`: tags the head of origin/main as
// `vX.Y.Z` and pushes the tag. The push starts .github/workflows/release.yml,
// which builds the image and the macOS app, deploys the server and publishes
// the GitHub release. Guide: docs/release.md (English: docs/release.en.md).
//
// The tag is the only place the version lives: nothing is committed, so main
// keeps receiving changes through pull requests only.

import { spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'

export class ReleaseError extends Error {}

/** Pages of the legal notice, published in the image (docs/deploy.md §3). */
export const LEGAL_NOTICE_FILES = ['web/src/legal/fr/notice.md', 'web/src/legal/en/notice.md']

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/
const TAG = /^v(\d+\.\d+\.\d+)$/
const BUMPS = ['patch', 'minor', 'major']

/** `[1, 2, 3]` for `1.2.3`, null for anything else. */
export function parseVersion(text) {
  const match = VERSION.exec(text)
  return match ? match.slice(1).map(Number) : null
}

/** Negative, zero or positive, as `a` is lower than, equal to or higher than `b`. */
export function compareVersions(a, b) {
  const [left, right] = [parseVersion(a), parseVersion(b)]
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index]
  }
  return 0
}

/** Highest version among release tags (`vX.Y.Z`); other tags are ignored. Null without any. */
export function latestVersion(tags) {
  return (
    tags
      .map((tag) => TAG.exec(tag.trim())?.[1])
      .filter(Boolean)
      .sort(compareVersions)
      .at(-1) ?? null
  )
}

/**
 * Version to release: the one given, or the latest one bumped. Refuses a
 * version that is not three numbers or not higher than the latest release.
 */
export function nextVersion(requested, latest) {
  const wanted = (requested ?? '').trim().replace(/^v/, '')
  let version = wanted
  if (BUMPS.includes(wanted)) {
    const [major, minor, patch] = parseVersion(latest ?? '0.0.0')
    if (wanted === 'major') version = `${major + 1}.0.0`
    else if (wanted === 'minor') version = `${major}.${minor + 1}.0`
    else version = `${major}.${minor}.${patch + 1}`
  }
  if (!parseVersion(version)) {
    throw new ReleaseError(`Give a version like 1.2.0, or patch, minor or major (got "${requested ?? ''}").`)
  }
  if (latest && compareVersions(version, latest) <= 0) {
    throw new ReleaseError(`Version ${version} must be higher than the latest release, ${latest}.`)
  }
  return version
}

/** Placeholders left in a legal page (`[à compléter]`, `[… to be completed]`). */
export function legalPlaceholders(markdown) {
  return [...markdown.matchAll(/\[[^\]\n]*(?:à compléter|to be completed)[^\]\n]*\]/g)].map(([text]) => text)
}

/** Options of the command line. */
export function parseArguments(argv) {
  const options = { requested: undefined, yes: false, skipLegalCheck: false }
  for (const argument of argv) {
    if (argument === '--yes' || argument === '-y') options.yes = true
    else if (argument === '--skip-legal-check') options.skipLegalCheck = true
    else if (argument.startsWith('-')) throw new ReleaseError(`Unknown option: ${argument}`)
    else if (options.requested === undefined) options.requested = argument
    else throw new ReleaseError(`Unexpected argument: ${argument}`)
  }
  return options
}

function git(args, { allowFailure = false } = {}) {
  const result = spawnSync('git', args, { encoding: 'utf8' })
  if (result.status !== 0 && !allowFailure) {
    throw new ReleaseError(`git ${args.join(' ')} failed:\n${result.stderr.trim()}`)
  }
  return result.status === 0 ? result.stdout.trim() : null
}

async function confirm(question) {
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return /^(y|yes|o|oui)$/i.test((await prompt.question(question)).trim())
  } finally {
    prompt.close()
  }
}

async function main() {
  const options = parseArguments(process.argv.slice(2))

  git(['fetch', '--quiet', '--tags', 'origin', 'main'])
  const target = git(['rev-parse', 'origin/main'])
  const latest = latestVersion(git(['tag', '--list', 'v*']).split('\n'))
  const version = nextVersion(options.requested, latest)
  const tag = `v${version}`
  if (git(['ls-remote', '--tags', 'origin', `refs/tags/${tag}`])) {
    throw new ReleaseError(`Tag ${tag} already exists on origin.`)
  }

  if (!options.skipLegalCheck) {
    const unfinished = LEGAL_NOTICE_FILES.filter(
      (file) => legalPlaceholders(git(['show', `origin/main:${file}`])).length > 0
    )
    if (unfinished.length > 0) {
      throw new ReleaseError(
        `The legal notice still holds placeholders (${unfinished.join(', ')}): fill it in through a pull request first, ` +
          'or pass --skip-legal-check for a server that is not open to the public yet.'
      )
    }
  }

  const unpushed = git(['rev-list', '--count', 'origin/main..HEAD'], { allowFailure: true })
  if (unpushed && unpushed !== '0') {
    console.warn(`Note: ${unpushed} local commit(s) are not on origin/main and will not be released.`)
  }

  console.log(`\nRelease ${tag} (latest: ${latest ? `v${latest}` : 'none'})`)
  console.log(`Commit:  ${git(['log', '-1', '--format=%h %s', target])}`)
  console.log('Pushing the tag builds the image and the macOS app, deploys the server and publishes the release.\n')
  if (!options.yes && !(await confirm(`Push ${tag}? [y/N] `))) {
    console.log('Nothing done.')
    return
  }

  git(['tag', '--annotate', tag, '--message', `Release ${version}`, target])
  const pushed = spawnSync('git', ['push', 'origin', `refs/tags/${tag}`], { stdio: 'inherit' })
  if (pushed.status !== 0) {
    git(['tag', '--delete', tag], { allowFailure: true })
    throw new ReleaseError(`Pushing ${tag} failed; the local tag was removed.`)
  }
  console.log(`\n${tag} pushed. Follow the run in GitHub › Actions › Release.`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    if (!(error instanceof ReleaseError)) throw error
    console.error(`\nRelease stopped: ${error.message}`)
    process.exitCode = 1
  })
}
