import { expect, test } from 'vitest'
import { maxGithubSnippetLines, parseGithubPermalink } from '@calepin/shared'
import {
  fromGithubSnippetRow,
  githubSnippetFromFile,
  githubSnippetLanguage,
  githubSnippetMaxAgeMs,
  githubSnippetNeedsLoad,
  githubSnippetRange,
  githubSnippetRetryMs,
  githubSnippetUseMs,
  isGithubSnippetStale,
  isGithubSnippetUseOld,
  isImmutableGithubRef,
  maxGithubSnippetLength,
  toGithubSnippetRow,
  type GithubSnippetMemo,
} from './github_snippets'

const sha = 'a'.repeat(40)
const now = Date.parse('2026-12-10T12:00:00.000Z')
const ago = (ms: number) => new Date(now - ms).toISOString()

test('only a full commit SHA is immutable', () => {
  expect(isImmutableGithubRef(sha)).toBe(true)
  expect(isImmutableGithubRef(sha.toUpperCase())).toBe(true)
  expect(isImmutableGithubRef('main')).toBe(false)
  expect(isImmutableGithubRef('abc1234')).toBe(false)
  expect(isImmutableGithubRef(`${sha}0`)).toBe(false)
})

test('a commit snippet is never stale, a branch one is after a day', () => {
  expect(isGithubSnippetStale(sha, ago(10 * githubSnippetMaxAgeMs), now)).toBe(false)
  expect(isGithubSnippetStale('main', ago(githubSnippetMaxAgeMs - 1000), now)).toBe(false)
  expect(isGithubSnippetStale('main', ago(githubSnippetMaxAgeMs + 1000), now)).toBe(true)
  expect(isGithubSnippetStale('main', 'not a date', now)).toBe(true)
})

test('a link is loaded when unknown, failed a while ago or loaded from an old branch copy', () => {
  const loaded = (fetchedAt: string, attemptedAt: number): GithubSnippetMemo => ({
    state: { status: 'loaded', snippet: { code: '', startLine: 1, endLine: 1, truncated: false } },
    fetchedAt,
    usedAt: fetchedAt,
    attemptedAt,
  })
  const failed = (attemptedAt: number): GithubSnippetMemo => ({
    state: { status: 'failed', reason: 'network' },
    fetchedAt: null,
    usedAt: null,
    attemptedAt,
  })
  const old = ago(2 * githubSnippetMaxAgeMs)
  const longAgo = now - githubSnippetRetryMs - 1

  expect(githubSnippetNeedsLoad(undefined, 'main', now)).toBe(true)
  expect(githubSnippetNeedsLoad(failed(now - 1000), 'main', now)).toBe(false)
  expect(githubSnippetNeedsLoad(failed(longAgo), 'main', now)).toBe(true)
  expect(githubSnippetNeedsLoad(loaded(old, longAgo), 'main', now)).toBe(true)
  expect(githubSnippetNeedsLoad(loaded(old, now - 1000), 'main', now)).toBe(false)
  expect(githubSnippetNeedsLoad(loaded(ago(1000), longAgo), 'main', now)).toBe(false)
  expect(githubSnippetNeedsLoad(loaded(old, longAgo), sha, now)).toBe(false)
})

test('the last use of a snippet is written again after an hour only', () => {
  expect(isGithubSnippetUseOld(ago(githubSnippetUseMs - 1000), now)).toBe(false)
  expect(isGithubSnippetUseOld(ago(githubSnippetUseMs + 1000), now)).toBe(true)
  expect(isGithubSnippetUseOld('', now)).toBe(true)
})

test('a binary file has no lines to show, even where the range itself looks like text', () => {
  const link = { startLine: 1, endLine: 1 }

  expect(githubSnippetFromFile('\uFFFDPNG\r\n\0\0\0\rIHDR', link)).toBe('binary')
  expect(githubSnippetFromFile('%PDF-1.7\nobj\0', link)).toBe('binary')
})

test('cuts the lines out of a file, or tells why it cannot', () => {
  expect(githubSnippetFromFile('a\nb\nc', { startLine: 2, endLine: 3 })).toEqual({
    code: 'b\nc',
    startLine: 2,
    endLine: 3,
    truncated: false,
  })
  expect(githubSnippetFromFile('a\nb', { startLine: 5, endLine: 6 })).toBe('not_found')
  expect(githubSnippetFromFile('x'.repeat(maxGithubSnippetLength + 1), { startLine: 1, endLine: 1 })).toBe(
    'too_large'
  )
})

test('converts between the cut lines and the cached row', () => {
  const link = parseGithubPermalink('https://github.com/o/r/blob/main/src/a.ts#L1-L900')
  if (!link) throw new Error('link expected')
  const snippet = { code: 'x', startLine: 1, endLine: maxGithubSnippetLines, truncated: true }

  const row = toGithubSnippetRow(link, snippet, '2026-12-10T12:00:00.000Z')

  expect(row).toEqual({
    key: 'o/r@main:src/a.ts#L1-L900',
    code: 'x',
    start_line: 1,
    end_line: maxGithubSnippetLines,
    truncated: true,
    fetched_at: '2026-12-10T12:00:00.000Z',
    used_at: '2026-12-10T12:00:00.000Z',
  })
  expect(fromGithubSnippetRow(row)).toEqual(snippet)
})

test('writes a range like GitHub does', () => {
  expect(githubSnippetRange({ startLine: 10, endLine: 20 })).toBe('L10-L20')
  expect(githubSnippetRange({ startLine: 7, endLine: 7 })).toBe('L7')
})

test('deduces the language from the file name', () => {
  expect(githubSnippetLanguage('main.ts')).toBe('ts')
  expect(githubSnippetLanguage('App.VUE')).toBe('vue')
  expect(githubSnippetLanguage('lib.d.ts')).toBe('ts')
  expect(githubSnippetLanguage('util.h')).toBe('c')
  expect(githubSnippetLanguage('Dockerfile')).toBe('dockerfile')
  expect(githubSnippetLanguage('Makefile')).toBe('makefile')
  expect(githubSnippetLanguage('notes.txt')).toBe('')
  expect(githubSnippetLanguage('LICENSE')).toBe('')
  expect(githubSnippetLanguage('.gitignore')).toBe('')
  expect(githubSnippetLanguage('weird.a"b')).toBe('')
})
