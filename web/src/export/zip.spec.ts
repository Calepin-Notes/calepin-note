import { expect, test } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { zipFiles } from './zip'

function unzipText(data: Uint8Array): Record<string, string> {
  return Object.fromEntries(Object.entries(unzipSync(data)).map(([path, bytes]) => [path, strFromU8(bytes)]))
}

test('stores files at their paths, in UTF-8', async () => {
  const data = await zipFiles([
    { path: 'Work/Plan.md', content: '# Été 🎉' },
    { path: 'top.md', content: 'x' },
  ])
  expect(unzipText(data)).toEqual({ 'Work/Plan.md': '# Été 🎉', 'top.md': 'x' })
})

test('adds a directory entry per folder, empty ones included', async () => {
  const data = await zipFiles([{ path: 'Work/Plan.md', content: 'x' }], ['Work', 'Work/Empty'])
  expect(Object.keys(unzipSync(data)).toSorted()).toEqual(['Work/', 'Work/Empty/', 'Work/Plan.md'])
})

test('keeps line endings byte for byte', async () => {
  const data = await zipFiles([{ path: 'a.md', content: 'one\r\ntwo\n' }])
  expect(unzipText(data)['a.md']).toBe('one\r\ntwo\n')
})

test('produces an empty but valid archive when there is nothing to export', async () => {
  expect(unzipSync(await zipFiles([]))).toEqual({})
})
