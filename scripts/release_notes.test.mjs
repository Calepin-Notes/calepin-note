import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { buildReleaseNotes, changelogTitle, classifyCommit, collectFromGit, webUrlFromRemote } from './release_notes.mjs'

const REPO = 'https://github.com/acme/app'
const input = { commits: [], changelogs: [], repoUrl: REPO, previousTag: 'v1.0.0', nextTag: 'v1.1.0' }

test('classifyCommit sorts by type, technical scopes apart', () => {
  assert.deepEqual(classifyCommit('feat(web,site): themes (#262)'), {
    section: 'feat',
    line: '- **web,site** — themes (#262)',
  })
  assert.equal(classifyCommit('fix: typo').section, 'fix')
  assert.equal(classifyCommit('fix(deploy): script').section, 'technical')
  assert.equal(classifyCommit('chore(release): one tag').section, 'technical')
  assert.deepEqual(classifyCommit('fix compose'), { section: 'other', line: '- fix compose' })
})

test('changelogTitle drops the date, and takes the subtitle when the title is the date alone', () => {
  assert.equal(changelogTitle('# 2026-12-23 : les thèmes'), 'les thèmes')
  assert.equal(changelogTitle('# 2026-12-09\n\n## CI : minutes\n'), 'CI : minutes')
  assert.equal(changelogTitle('# 2026-12-09\ntext'), '2026-12-09')
  assert.equal(changelogTitle('text'), null)
})

test('buildReleaseNotes writes English sections in chronological order, with links', () => {
  const notes = buildReleaseNotes({
    ...input,
    commits: ['fix: third', 'feat: second', 'feat: first'],
    changelogs: [{ path: 'docs/changelog/a.md', title: 'Notes [beta]' }],
  })

  assert.equal(
    notes,
    `## ✨ New features\n\n- first\n- second\n\n## 🐛 Fixes\n\n- third\n\n## 📚 Details\n\n- [Notes \\[beta\\]](${REPO}/blob/v1.1.0/docs/changelog/a.md)\n\n**Compare**: [v1.0.0...v1.1.0](${REPO}/compare/v1.0.0...v1.1.0)\n`
  )
})

test('buildReleaseNotes handles a first release and an empty one', () => {
  assert.equal(buildReleaseNotes({ ...input, commits: ['feat: first'], previousTag: null }), '## ✨ New features\n\n- first\n')
  assert.match(buildReleaseNotes(input), /^_No changes\._/)
})

test('webUrlFromRemote drops credentials', () => {
  for (const remote of ['git@github.com:acme/app.git', 'ssh://git@github.com:22/acme/app.git', 'https://user:token@github.com/acme/app.git\n']) {
    assert.equal(webUrlFromRemote(remote), REPO)
  }
})

test('collectFromGit reads the commits and the changelog entries added since the tag', () => {
  const repo = mkdtempSync(join(tmpdir(), 'release-notes-'))
  const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false']
  const git = (...args) => execFileSync('git', [...identity, ...args], { cwd: repo })
  const commit = (subject, file, content) => {
    mkdirSync(join(repo, 'docs/changelog'), { recursive: true })
    writeFileSync(join(repo, 'docs/changelog', file), content)
    git('add', '-A')
    git('commit', '-q', '--no-verify', '-m', subject)
  }
  try {
    git('init', '-q', '-b', 'main')
    commit('feat: base', 'base.md', '# Base\n')
    git('tag', 'v0.1.0')
    commit('docs: readme', 'README.md', '# Changelog\n')
    commit('fix: next', 'next.md', '# 2026-01-02 : Next\n')

    assert.deepEqual(collectFromGit('v0.1.0', 'HEAD', repo), {
      commits: ['fix: next', 'docs: readme'],
      changelogs: [{ path: 'docs/changelog/next.md', title: 'Next' }],
    })
    assert.deepEqual(collectFromGit(null, 'v0.1.0', repo), { commits: ['feat: base'], changelogs: [] })
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})
