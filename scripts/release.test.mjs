import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'

import {
  ReleaseError,
  compareVersions,
  latestVersion,
  nextVersion,
  parseArguments,
  parseVersion,
  release,
} from './release.mjs'
import config, {
  LEGAL_NOTICE_FILES,
  WHATS_NEW_FILE,
  checkLegalNotice,
  checkWhatsNew,
  legalPlaceholders,
  whatsNewVersions,
} from './release_config.mjs'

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
  assert.equal(nextVersion('fix', '1.2.4'), '1.2.5')
  assert.equal(nextVersion('feat', '1.2.4'), '1.3.0')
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
    assert.throws(() => nextVersion(requested, '1.2.4'), /Give fix, feat, major/)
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

test('checkLegalNotice names the pages left to fill in', () => {
  const show = (path) => (path.includes('/fr/') ? 'Adresse : [à compléter]' : 'Address: 1 rue de la Paix')

  assert.match(checkLegalNotice({ show }), /web\/src\/legal\/fr\/notice\.md\)/)
  assert.equal(checkLegalNotice({ show: () => 'Filled in' }), null)
})

test('whatsNewVersions reads the entries of the real file', () => {
  const versions = whatsNewVersions(read(WHATS_NEW_FILE))

  assert.ok(versions.length > 0)
  assert.equal(versions.length, read(WHATS_NEW_FILE).match(/^ {4}version: /gm).length)
})

test('checkWhatsNew asks for an entry newer than the latest tag', () => {
  const show = () => "  {\n    version: '0.4.0',\n    date: '2026-12-28',\n  },"

  assert.equal(checkWhatsNew({ show, tags: () => ['v0.3.0', 'v0.2.2'] }), null)
  assert.equal(checkWhatsNew({ show, tags: () => [] }), null)
  assert.match(checkWhatsNew({ show, tags: () => ['v0.4.0', 'v0.3.0'] }), /since v0\.4\.0: add an entry to web/)
  assert.match(checkWhatsNew({ show: () => '', tags: () => [] }), /since the start/)
})

test('parseArguments reads the version and the flags', () => {
  assert.deepEqual(parseArguments(['minor', '--commit', 'abc', '--dry-run', '--yes', '--skip-legal-check'], config.checks), {
    requested: 'minor',
    commit: 'abc',
    yes: true,
    dryRun: true,
    skipped: ['--skip-legal-check'],
  })
})

test('parseArguments refuses an unknown option, a second version or a missing commit', () => {
  assert.throws(() => parseArguments(['1.0.0', '--force']), /Unknown option/)
  assert.throws(() => parseArguments(['1.0.0', '1.1.0']), /Unexpected argument/)
  assert.throws(() => parseArguments(['1.0.0', '--commit']), /needs a commit/)
})

describe('release, in a throwaway repository', () => {
  let root
  let work
  const git = (...args) => execFileSync('git', args, { cwd: work, encoding: 'utf8', stdio: 'pipe' }).trim()
  const commit = (subject) => git('commit', '--quiet', '--allow-empty', '--no-verify', '-m', subject)
  const push = () => git('push', '--quiet', 'origin', 'main')
  const remoteTags = () => git('ls-remote', '--tags', '--refs', 'origin').replace(/^.*refs\/tags\//gm, '')
  const start = (argv, overrides = {}) =>
    release(argv, {
      cwd: work,
      config: { ...config, checks: [] },
      log: () => {},
      ask: () => assert.fail('unexpected question'),
      gh: () => assert.fail('the workflow publishes the release, not the script'),
      ...overrides,
    })

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'release-'))
    work = join(root, 'work')
    execFileSync('git', ['init', '--quiet', '--bare', join(root, 'origin.git')])
    execFileSync('git', ['init', '--quiet', '--initial-branch=main', work])
    const settings = {
      'user.name': 'Test',
      'user.email': 'test@example.com',
      'commit.gpgsign': 'false',
      'tag.gpgsign': 'false',
      'core.hooksPath': '/dev/null',
    }
    for (const [name, value] of Object.entries(settings)) git('config', name, value)
    git('remote', 'add', 'origin', join(root, 'origin.git'))
    commit('feat: base')
    push()
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  test('tags origin/main, whatever the branch, and leaves the release to the workflow', async () => {
    git('switch', '--quiet', '-c', 'work')
    commit('feat: not merged')

    assert.equal(await start(['minor', '--yes']), 'v0.1.0')
    assert.equal(remoteTags(), 'v0.1.0')
    assert.equal(git('rev-parse', 'v0.1.0^{commit}'), git('rev-parse', 'origin/main'))
  })

  test('--commit releases another commit of main, never one outside it', async () => {
    const first = git('rev-parse', 'HEAD')
    commit('fix: next')
    push()
    await start(['1.0.0', '--commit', first, '--yes'])
    assert.equal(git('rev-parse', 'v1.0.0^{commit}'), first)

    commit('feat: local')
    await assert.rejects(start(['fix', '--commit', 'HEAD', '--yes']), /not on origin\/main/)
  })

  test('refuses a release without any new commit', async () => {
    await start(['fix', '--yes'])
    await assert.rejects(start(['fix', '--yes']), /No commit since v0\.0\.1/)
  })

  test('a dry run or a refusal creates nothing', async () => {
    assert.equal(await start(['fix', '--dry-run']), null)
    assert.equal(await start(['fix'], { ask: async () => false }), null)
    assert.equal(git('tag', '--list') + remoteTags(), '')
  })

  test('removes the local tag when the push fails', async () => {
    git('config', 'remote.origin.pushurl', join(root, 'missing.git'))
    await assert.rejects(start(['fix', '--yes']), ReleaseError)
    assert.equal(git('tag', '--list'), '')
  })

  test('a check stops the release unless its flag skips it', async () => {
    const blocked = { ...config, checks: [{ skipFlag: '--skip-legal-check', run: () => 'Not filled in' }] }

    await assert.rejects(start(['fix', '--yes'], { config: blocked }), /Not filled in \(--skip-legal-check/)
    assert.equal(await start(['fix', '--yes', '--skip-legal-check'], { config: blocked }), 'v0.0.1')
  })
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
  assert.match(jobs.release, /needs: \[verify, desktop, deploy\]/)
})

test('the release workflow builds the desktop app with the version of the tag', () => {
  assert.match(workflowJobs().desktop, /APP_VERSION: \$\{\{ needs\.verify\.outputs\.version \}\}/)
})

test('the release workflow gives the web app of the image the version of the tag', () => {
  assert.match(workflowJobs().image, /build-args: \|\n\s+APP_VERSION=\$\{\{ needs\.verify\.outputs\.version \}\}/)
  assert.match(read('docker/Dockerfile'), /^ARG APP_VERSION=$/m)
  assert.match(read('docker/Dockerfile'), /APP_VERSION="\$APP_VERSION" pnpm --filter web exec vite build/)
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

test('the release workflow replaces the files of an existing release instead of failing', () => {
  assert.match(workflowJobs().release, /gh release upload "\$TAG" installers\/\* --clobber --repo "\$1"/)
})

test('the release job also publishes each installer under the fixed name the site links', () => {
  const brand = read('shared/src/brand.ts')
  const release = workflowJobs().release

  for (const [key, variable, pattern] of [
    ['macos', 'MACOS_NAME', '*_aarch64.dmg'],
    ['macosIntel', 'MACOS_INTEL_NAME', '*_x64.dmg'],
    ['windows', 'WINDOWS_NAME', '*-setup.exe'],
    ['appImage', 'APPIMAGE_NAME', '*.AppImage'],
    ['deb', 'DEB_NAME', '*.deb'],
  ]) {
    const name = brand.match(new RegExp(`${key}: (["'])(.+?)\\1`))?.[2]
    assert.ok(name, key)
    assert.ok(release.includes(`${variable}: ${name}\n`), name)
    assert.ok(release.includes(`cp installers/${pattern} "installers/$${variable}"`), pattern)
  }
})

test('the release workflow publishes the installers in the downloads repository of the brand file', () => {
  const [, repository] = read('shared/src/brand.ts').match(/downloadsRepository: '(.+?)'/)
  const { verify, release } = workflowJobs()

  assert.ok(read('.github/workflows/release.yml').includes(`\n  DOWNLOADS_REPO: ${repository}\n`), repository)
  assert.match(release, /"https:\/\/github\.com\/\$DOWNLOADS_REPO\/releases\/download\/\$TAG"/)
  // Checked before the deployment: the site links to it.
  assert.match(verify, /DOWNLOADS_REPO_TOKEN/)
  assert.match(verify, /"public true"/)
  assert.match(verify, /-X POST "repos\/\$DOWNLOADS_REPO\/releases\/generate-notes"/)
})

test('the release job also publishes in this repository, after the downloads one, for the apps installed before it', () => {
  const { release } = workflowJobs()
  const downloads = release.indexOf('publish "$DOWNLOADS_REPO" public_notes.md')
  const code = release.indexOf('publish "$GH_REPO" notes.md --verify-tag')

  assert.ok(downloads > 0)
  assert.ok(code > downloads)
})

test('the public notes hold no commit of this repository', () => {
  const { release } = workflowJobs()

  assert.match(release, /install_guide > public_notes\.md\n/)
  assert.doesNotMatch(release, /release_notes\.mjs.*public_notes/)
})

test('the release workflow builds the installers of every system', () => {
  const { desktop } = workflowJobs()

  assert.match(desktop, /system: macos, runner: macos-latest, target: aarch64-apple-darwin/)
  assert.match(desktop, /system: macos-intel, runner: macos-latest, target: x86_64-apple-darwin/)
  assert.match(desktop, /system: windows, runner: windows-latest/)
  assert.match(desktop, /system: linux, runner: ubuntu-22\.04/)
})

test('the release workflow installs the tray library the Linux bundles are built with', () => {
  // Without it the app compiles, then the bundler stops: "Can't detect any appindicator library".
  assert.match(workflowJobs().desktop, /apt-get install -y .*\blibayatana-appindicator3-dev\b/)
})

test('the release job writes the notes with the shared script, since the last published release', () => {
  const release = workflowJobs().release

  assert.match(release, /fetch-depth: 0/)
  assert.match(release, /PREVIOUS="\$\(gh release list --exclude-drafts/)
  assert.match(release, /node scripts\/release_notes\.mjs "\$PREVIOUS" "\$TAG" "\$TAG"/)
})

test('the release workflow gives the Apple secrets to the macOS builds only', () => {
  const { desktop } = workflowJobs()

  for (const name of ['APPLE_CERTIFICATE', 'APPLE_CERTIFICATE_PASSWORD', 'APPLE_API_ISSUER', 'APPLE_API_KEY']) {
    assert.ok(desktop.includes(`${name}: \${{ startsWith(matrix.system, 'macos') && secrets.${name} || '' }}\n`), name)
  }
  const key = desktop.slice(desktop.indexOf('- name: Write the Apple notarization key'))
  assert.match(key, /^.*\n\s+if: startsWith\(matrix\.system, 'macos'\)\n/)
  assert.match(key, /PRIVATE_KEY: \$\{\{ secrets\.APPLE_API_PRIVATE_KEY \}\}/)
  assert.match(key, /APPLE_API_KEY_PATH=\$RUNNER_TEMP/)
})

test('the release workflow checks the signed app before its installers are kept', () => {
  const { desktop } = workflowJobs()
  const check = desktop.indexOf('- name: Check that macOS accepts the app')

  assert.ok(check > desktop.indexOf('- name: Build the installers'))
  assert.ok(check < desktop.indexOf('actions/upload-artifact'))
  for (const command of ['codesign --verify', 'xcrun stapler validate', 'spctl --assess --type execute']) {
    assert.ok(desktop.indexOf(command) > check, command)
  }
})

test('the release workflow signs the updates and publishes their feed', () => {
  const { desktop, release } = workflowJobs()

  assert.match(desktop, /DESKTOP_UPDATE_PUBLIC_KEY: \$\{\{ vars\.DESKTOP_UPDATE_PUBLIC_KEY \}\}/)
  assert.match(desktop, /TAURI_SIGNING_PRIVATE_KEY: \$\{\{ secrets\.TAURI_SIGNING_PRIVATE_KEY \}\}/)
  for (const signed of ['macos/*.app.tar.gz', 'nsis/*-setup.exe', 'appimage/*.AppImage']) {
    assert.ok(desktop.includes(`bundle/${signed}\n`), signed)
    assert.ok(desktop.includes(`bundle/${signed}.sig\n`), signed)
  }
  assert.match(release, /node scripts\/desktop_updates\.mjs downloaded installers "\$VERSION"/)
})
