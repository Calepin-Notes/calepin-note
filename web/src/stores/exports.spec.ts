import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { noticeOf } from '@/test/notices'
import { useExportsStore, type ExportOutcome } from './exports'

beforeEach(() => setActivePinia(createPinia()))

const notice = () => noticeOf('export')

/** An export under way, and what ends it. */
function pendingExport() {
  let finish: (outcome: ExportOutcome) => void = () => undefined
  const task = () => new Promise<ExportOutcome>((resolve) => (finish = resolve))
  return { task, finish: (outcome: ExportOutcome) => finish(outcome) }
}

test('names the downloaded file, for a moment', async () => {
  const exports = useExportsStore()

  await exports.run(async () => ({ fileName: 'archive.zip' }))

  expect(notice()).toMatchObject({ text: 'Export complete: archive.zip', tone: 'info' })
  expect(notice()?.duration).not.toBeNull()
  expect(exports.busy).toBe(false)
})

test('shows a failure until closed, its reason apart, instead of throwing', async () => {
  await useExportsStore().run(() => Promise.reject(new Error('quota exceeded')))

  expect(notice()).toMatchObject({
    text: 'The export failed. Try again.',
    tone: 'error',
    detail: 'quota exceeded',
    duration: null,
  })
})

test('shows a failure without a reason when there was nothing to export', async () => {
  await useExportsStore().run(async () => null)

  expect(notice()?.tone).toBe('error')
  expect(notice()?.detail).toBeUndefined()
})

test('is busy while an export runs and ignores a second one', async () => {
  const exports = useExportsStore()
  const { task, finish } = pendingExport()
  const first = exports.run(task)
  expect(exports.busy).toBe(true)
  let secondRan = false

  await exports.run(async () => {
    secondRan = true
    return { fileName: 'x' }
  })
  finish({ fileName: 'archive.zip' })
  await first

  expect(secondRan).toBe(false)
  expect(notice()?.text).toContain('archive.zip')
})

test('clears the previous notice when a new export starts', async () => {
  const exports = useExportsStore()
  await exports.run(async () => null)
  const { task, finish } = pendingExport()

  const running = exports.run(task)

  expect(notice()).toBeUndefined()
  finish({ fileName: 'b.zip' })
  await running
})

test('says how many images are not in the archive, until closed', async () => {
  await useExportsStore().run(async () => ({ fileName: 'a.zip', missingImages: 2 }))

  expect(notice()?.text).toContain('2 images are not in the archive')
  expect(notice()?.duration).toBeNull()
})
