import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useExportsStore, type ExportOutcome } from './exports'

beforeEach(() => setActivePinia(createPinia()))

test('records a success with the downloaded file name', async () => {
  const exports = useExportsStore()
  await exports.run('all', async () => ({ fileName: 'archive.zip' }))
  expect(exports.notice).toEqual({ scope: 'all', outcome: 'success', fileName: 'archive.zip' })
  expect(exports.busy).toBe(false)
})

test('records a failure with its reason instead of throwing', async () => {
  const exports = useExportsStore()
  await exports.run('note', () => Promise.reject(new Error('quota exceeded')))
  expect(exports.notice).toEqual({ scope: 'note', outcome: 'failure', detail: 'quota exceeded' })
})

test('records a failure when there was nothing to export', async () => {
  const exports = useExportsStore()
  await exports.run('note', async () => null)
  expect(exports.notice).toEqual({ scope: 'note', outcome: 'failure' })
})

test('is busy while an export runs and ignores a second one', async () => {
  const exports = useExportsStore()
  let finish: (outcome: ExportOutcome) => void = () => undefined
  const first = exports.run('all', () => new Promise<ExportOutcome>((resolve) => (finish = resolve)))
  expect(exports.busy).toBe(true)
  let secondRan = false
  await exports.run('note', async () => {
    secondRan = true
    return { fileName: 'x' }
  })
  finish({ fileName: 'archive.zip' })
  await first
  expect(secondRan).toBe(false)
  expect(exports.notice?.fileName).toBe('archive.zip')
})

test('clears the previous notice when a new export starts', async () => {
  const exports = useExportsStore()
  await exports.run('all', async () => ({ fileName: 'a.zip' }))
  let finish: (outcome: ExportOutcome) => void = () => undefined
  const running = exports.run('all', () => new Promise<ExportOutcome>((resolve) => (finish = resolve)))
  expect(exports.notice).toBeNull()
  finish({ fileName: 'b.zip' })
  await running
})

test('dismiss clears the notice', async () => {
  const exports = useExportsStore()
  await exports.run('all', async () => ({ fileName: 'a.zip' }))
  exports.dismiss()
  expect(exports.notice).toBeNull()
})

test('keeps the number of images left out of the archive', async () => {
  const exports = useExportsStore()
  await exports.run('all', async () => ({ fileName: 'a.zip', missingImages: 2 }))
  expect(exports.notice).toEqual({ scope: 'all', outcome: 'success', fileName: 'a.zip', missingImages: 2 })
})
