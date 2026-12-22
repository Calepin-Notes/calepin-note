import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  LEGAL_NOTICE_FILES,
  ReleaseError,
  compareVersions,
  latestVersion,
  legalPlaceholders,
  nextVersion,
  parseArguments,
  parseVersion,
} from './release.mjs'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('parseVersion reads three numbers', () => {
  assert.deepEqual(parseVersion('1.20.3'), [1, 20, 3])
})

test('parseVersion refuses anything else', () => {
  for (const text of ['v1.2.3', '1.2', '1.2.3-beta.1', '']) assert.equal(parseVersion(text), null)
})

test('compareVersions compares numbers, not text', () => {
  assert.ok(compareVersions('1.10.0', '1.9.0') > 0)
  assert.ok(compareVersions('1.2.3', '2.0.0') < 0)
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0)
})

test('latestVersion keeps the highest release tag and ignores the others', () => {
  assert.equal(latestVersion(['v1.9.0', 'v1.10.0', 'desktop-v3.0.0', 'v2.0.0-rc.1', '']), '1.10.0')
})

test('latestVersion returns null without release tags', () => {
  assert.equal(latestVersion(['', 'desktop-v0.1.0']), null)
})

test('nextVersion takes the version given, with or without v', () => {
  assert.equal(nextVersion('1.3.0', '1.2.4'), '1.3.0')
  assert.equal(nextVersion('v1.3.0', '1.2.4'), '1.3.0')
})

test('nextVersion bumps the latest release', () => {
  assert.equal(nextVersion('patch', '1.2.4'), '1.2.5')
  assert.equal(nextVersion('minor', '1.2.4'), '1.3.0')
  assert.equal(nextVersion('major', '1.2.4'), '2.0.0')
})

test('nextVersion bumps from 0.0.0 for the first release', () => {
  assert.equal(nextVersion('minor', null), '0.1.0')
  assert.equal(nextVersion('1.0.0', null), '1.0.0')
})

test('nextVersion refuses a version that is not higher than the latest', () => {
  assert.throws(() => nextVersion('1.2.4', '1.2.4'), ReleaseError)
  assert.throws(() => nextVersion('1.1.9', '1.2.4'), /must be higher/)
})

test('nextVersion refuses a missing or malformed version', () => {
  for (const requested of [undefined, '', '1.3', 'next']) {
    assert.throws(() => nextVersion(requested, '1.2.4'), /Give a version/)
  }
})

test('legalPlaceholders finds the French and English placeholders', () => {
  const markdown = '- Adresse : [à compléter]\n- Backup: [storage provider and country to be completed]\nSee the [terms](/legal/terms).'

  assert.deepEqual(legalPlaceholders(markdown), ['[à compléter]', '[storage provider and country to be completed]'])
})

test('legalPlaceholders accepts a filled page', () => {
  assert.deepEqual(legalPlaceholders('- Adresse : 1 rue de la Paix\nVoir les [conditions](/legal/terms).'), [])
})

test('the legal notice files exist where the release looks for them', () => {
  for (const file of LEGAL_NOTICE_FILES) assert.match(read(file), /\S/)
})

test('parseArguments reads the version and the flags', () => {
  assert.deepEqual(parseArguments(['minor', '--yes', '--skip-legal-check']), {
    requested: 'minor',
    yes: true,
    skipLegalCheck: true,
  })
})

test('parseArguments refuses an unknown option or a second version', () => {
  assert.throws(() => parseArguments(['1.0.0', '--force']), /Unknown option/)
  assert.throws(() => parseArguments(['1.0.0', '1.1.0']), /Unexpected argument/)
})

/** The jobs of the release workflow, by name, as text. */
function workflowJobs() {
  const workflow = read('.github/workflows/release.yml')
  const jobs = workflow.slice(workflow.indexOf('\njobs:'))
  return Object.fromEntries(
    jobs
      .split(/\n(?=  [a-z]+:\n)/)
      .slice(1)
      .map((block) => [/^ {2}([a-z]+):/.exec(block)[1], block])
  )
}

test('the release workflow runs for version tags only, never on a branch push or a pull request', () => {
  const workflow = read('.github/workflows/release.yml')
  const triggers = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\nconcurrency:'))

  assert.match(triggers, /^ {2}push:\n {4}tags: \['v\*\.\*\.\*'\]$/m)
  assert.doesNotMatch(triggers, /branches|pull_request|schedule|workflow_dispatch/)
})

test('the release workflow writes to the repository in the release job only, and packages in the image job only', () => {
  const jobs = workflowJobs()

  assert.deepEqual(Object.keys(jobs), ['verify', 'image', 'deploy', 'desktop', 'release'])
  for (const [name, block] of Object.entries(jobs)) {
    assert.equal(/contents: write/.test(block), name === 'release', name)
    assert.equal(/packages: write/.test(block), name === 'image', name)
  }
})

test('the release workflow deploys and publishes only what the verify job accepted', () => {
  const jobs = workflowJobs()

  assert.match(jobs.verify, /git merge-base --is-ancestor "\$GITHUB_SHA" origin\/main/)
  assert.match(jobs.image, /needs: verify/)
  assert.match(jobs.deploy, /needs: \[verify, image\]/)
  assert.match(jobs.desktop, /needs: verify/)
  assert.match(jobs.release, /needs: \[desktop, deploy\]/)
})

test('the release workflow builds the desktop app with the version of the tag', () => {
  assert.match(workflowJobs().desktop, /APP_VERSION: \$\{\{ needs\.verify\.outputs\.version \}\}/)
})

test('the release workflow deploys with scripts/deploy.sh from the checkout of the tag, the host key checked', () => {
  const deploy = workflowJobs().deploy

  assert.match(deploy, /StrictHostKeyChecking=yes/)
  assert.match(deploy, /git checkout --quiet --detach 'refs\/tags\/\$TAG' && sh scripts\/deploy\.sh '\$IMAGE' '\$VERSION'/)
})

test('the release workflow keeps untrusted values out of its shell scripts', () => {
  const runs = [...read('.github/workflows/release.yml').matchAll(/run: \|\n((?: {10}.*\n|\n)+)/g)].map(([, body]) => body)

  assert.ok(runs.length > 0)
  for (const body of runs) assert.doesNotMatch(body, /\$\{\{/)
})

test('the release workflow replaces the file of an existing release instead of failing', () => {
  assert.match(workflowJobs().release, /gh release upload "\$TAG" dmg\/\*\.dmg --clobber/)
})

test('the release job also publishes the disk image under the fixed name the site links', () => {
  const name = read('shared/src/brand.ts').match(/desktopDownloadName: "([^"]+)"/)?.[1]
  const release = workflowJobs().release

  assert.ok(name)
  assert.match(release, new RegExp(`DOWNLOAD_NAME: ${name.replaceAll('.', '\\.')}\\n`))
  assert.match(release, /cp dmg\/\*\.dmg "dmg\/\$DOWNLOAD_NAME"/)
})

