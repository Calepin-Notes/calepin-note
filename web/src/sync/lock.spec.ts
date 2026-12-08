import { expect, test } from 'vitest'
import { withExclusiveLock, type LockManagerLike } from './lock'

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => (resolve = done))
  return { promise, resolve }
}

/** Minimal Web Locks: `ifAvailable` gets null while the name is held. */
function fakeLocks(): LockManagerLike {
  const held = new Set<string>()
  return {
    async request(name, _options, callback) {
      if (held.has(name)) return callback(null)
      held.add(name)
      try {
        return await callback({ name })
      } finally {
        held.delete(name)
      }
    },
  }
}

test('without Web Locks, a second holder in the same tab is refused', async () => {
  const gate = deferred()
  const first = withExclusiveLock('l', () => gate.promise.then(() => 1), null)

  const second = await withExclusiveLock('l', async () => 2, null)
  gate.resolve()

  expect(second).toEqual({ acquired: false })
  expect(await first).toEqual({ acquired: true, value: 1 })
})

test('with Web Locks, a lock held elsewhere is refused without waiting', async () => {
  const locks = fakeLocks()
  const gate = deferred()
  const first = withExclusiveLock('l', () => gate.promise, locks)

  const second = await withExclusiveLock('l', async () => 'x', locks)
  gate.resolve()
  await first

  expect(second).toEqual({ acquired: false })
})

test('the lock is released after a failure', async () => {
  await expect(withExclusiveLock('l', () => Promise.reject(new Error('boom')), null)).rejects.toThrow('boom')

  expect(await withExclusiveLock('l', async () => 'ok', null)).toEqual({ acquired: true, value: 'ok' })
})

test('different names do not exclude each other', async () => {
  const gate = deferred()
  const first = withExclusiveLock('a', () => gate.promise, null)

  expect(await withExclusiveLock('b', async () => 1, null)).toEqual({ acquired: true, value: 1 })
  gate.resolve()
  await first
})
