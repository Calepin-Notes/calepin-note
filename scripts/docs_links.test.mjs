// Links between the documentation files: the target exists, and so does the
// heading its `#anchor` names. English is the main language: `X.fr.md` is the
// French version of `X.md`.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const markdownIn = (directory) =>
  readdirSync(join(root, directory))
    .filter((name) => name.endsWith('.md'))
    .map((name) => join(root, directory, name))
const pages = [...markdownIn('.'), ...markdownIn('docs'), ...markdownIn('desktop'), ...markdownIn('docs/downloads-repository'), ...markdownIn('examples/plugins')]

const read = (path) => readFileSync(path, 'utf8')
const withoutCode = (markdown) => markdown.replace(/^ *```[\s\S]*?^ *```/gm, '')
/** The code spans too, but the label of a link may be one. */
const withoutExamples = (markdown) => withoutCode(markdown).replace(/`[^`\n]*\]\([^`\n]*`/g, '')
const headings = (path) => [...withoutCode(read(path)).matchAll(/^(#{1,6}) +(.+)$/gm)]

/** The anchor GitHub gives to a heading. */
const anchorOf = (heading) =>
  heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '')
    .replaceAll(' ', '-')
const anchors = (path) => headings(path).map(([, , text]) => anchorOf(text))

/** Problem of a link found in `from`, or null. */
function problemOf(from, link) {
  const [path, anchor] = link.split('#')
  const target = path === '' ? from : join(dirname(from), decodeURIComponent(path))
  if (!existsSync(target)) return `${relative(root, from)}: ${link} does not exist`
  if (anchor && target.endsWith('.md') && !anchors(target).includes(decodeURIComponent(anchor)))
    return `${relative(root, from)}: ${link} names no heading`
  return null
}

test('the relative links of the documentation lead to a file and a heading that exist', () => {
  const problems = pages.flatMap((page) =>
    [...withoutExamples(read(page)).matchAll(/\]\(([^)\s]+)\)/g)]
      .map(([, link]) => link)
      .filter((link) => !/^[a-z]+:/i.test(link))
      .map((link) => problemOf(page, link))
      .filter(Boolean)
  )
  assert.deepEqual(problems, [])
})

test('the install guide linked from the release notes exists', () => {
  // Home page of the public repository, copied from here by hand (docs/release.md).
  assert.match(read(join(root, '.github/workflows/release.yml')), /https:\/\/github\.com\/\$DOWNLOADS_REPO#readme/)
  const guide = read(join(root, 'docs/downloads-repository/README.md'))
  const brand = read(join(root, 'shared/src/brand.ts'))
  const [, repository] = brand.match(/downloadsRepository: '(.+?)'/)
  assert.ok(guide.includes(`https://github.com/${repository}/releases/latest`))
  const [, names] = brand.match(/desktopDownloads: \{([\s\S]+?)\n {2}\}/)
  for (const [, name] of names.matchAll(/: '(.+?)'/g)) assert.ok(guide.includes(`\`${name}\``), name)
})

test('each French page has its English page, with the same heading levels', () => {
  const french = pages.filter((page) => page.endsWith('.fr.md'))
  assert.ok(french.length > 0)
  for (const page of french) {
    const english = page.replace(/\.fr\.md$/, '.md')
    const levels = (path) => headings(path).map(([, level]) => level)
    assert.deepEqual(levels(page), levels(english), relative(root, page))
    assert.ok(read(page).includes(relative(dirname(page), english)), `${relative(root, page)} names its English version`)
    assert.ok(read(english).includes(relative(dirname(page), page)), `${relative(root, english)} names its French version`)
  }
})
