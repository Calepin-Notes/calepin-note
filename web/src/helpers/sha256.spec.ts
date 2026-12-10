import { expect, test } from 'vitest'
import { sha256Hex } from './sha256'

test('hashes a file like sha256sum does', async () => {
  expect(await sha256Hex(new Blob(['abc']))).toBe(
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  )
})

test('hashes an empty file', async () => {
  expect(await sha256Hex(new Blob([]))).toBe(
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  )
})
