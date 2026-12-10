import { test } from '@japa/runner'
import { rejectOnAbort } from '#helpers/abort'

test.group('helpers / abort', () => {
  test('resolves with the value of the promise', async ({ assert }) => {
    const controller = new AbortController()

    assert.equal(await rejectOnAbort(Promise.resolve('done'), controller.signal), 'done')
  })

  test('rejects with the error of the promise', async ({ assert }) => {
    const controller = new AbortController()

    await assert.rejects(
      () => rejectOnAbort(Promise.reject(new Error('lookup failed')), controller.signal),
      'lookup failed'
    )
  })

  test('rejects with the abort reason when the signal aborts first', async ({ assert }) => {
    const controller = new AbortController()
    const never = new Promise<string>(() => {})

    const pending = rejectOnAbort(never, controller.signal)
    controller.abort(new Error('too late'))

    await assert.rejects(() => pending, 'too late')
  })

  test('rejects at once when the signal is already aborted', async ({ assert }) => {
    const controller = new AbortController()
    controller.abort(new Error('already'))

    await assert.rejects(() => rejectOnAbort(Promise.resolve('done'), controller.signal), 'already')
  })
})
