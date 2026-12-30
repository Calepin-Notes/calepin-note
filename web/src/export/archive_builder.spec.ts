import { afterEach, expect, test, vi } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import type { ExportLibrary } from '@calepin/shared'
import { buildNote, buildNotebook } from '@/helpers/entities'
import { buildArchive } from './archive_builder'
import { serveArchiveJob, type ArchiveJob } from './archive_jobs'
import type { AttachmentReader } from './exporter'
import * as zip from './zip'

afterEach(() => vi.restoreAllMocks())

const ctx = (id: string) => ({ userId: 'u1', id, now: '2026-12-01T10:00:00.000Z' })
const catId = '0190c0de-0000-7000-8000-000000000001'

function markdownJob(body: string): ArchiveJob {
  const library: ExportLibrary = {
    notebooks: [buildNotebook(ctx('work'), { name: 'Work', parentId: null, position: 1 })],
    notes: [buildNote(ctx('plan'), { notebookId: 'work', title: 'Plan', body })],
    tags: [],
    noteTags: [],
  }
  return { kind: 'markdown', library, rootNotebookId: null }
}

const readCat: AttachmentReader = async () =>
  new Map([[catId, { filename: 'cat.png', bytes: new Uint8Array([1, 2, 3]) }]])

/** A worker running the real job: messages cross a channel, copied and transferred like in a browser. */
function jobWorker() {
  const { port1, port2 } = new MessageChannel()
  serveArchiveJob({
    postMessage: (message, options) => port2.postMessage(message, options),
    addEventListener: (_type, listener) => port2.addEventListener('message', listener),
  })
  port1.start()
  port2.start()
  const terminate = vi.fn(() => port1.close())
  return Object.assign(port1, { terminate }) as unknown as Worker & { terminate: typeof terminate }
}

/** A worker whose file cannot be loaded. */
function brokenWorker(): Worker {
  const target = new EventTarget()
  const postMessage = () => queueMicrotask(() => target.dispatchEvent(new Event('error')))
  return Object.assign(target, { postMessage, terminate: vi.fn() }) as unknown as Worker
}

test('builds the archive in the worker, with the images it asks for, then ends it', async () => {
  const worker = jobWorker()

  const archive = await buildArchive(markdownJob(`![cat](attachment:${catId})`), readCat, () => worker)

  const files = unzipSync(archive.data)
  expect(strFromU8(files['Work/Plan.md'] ?? new Uint8Array())).toContain(`](../attachments/${catId}/cat.png)`)
  expect(files[`attachments/${catId}/cat.png`]).toEqual(new Uint8Array([1, 2, 3]))
  expect(archive.missingImages).toBe(0)
  expect(worker.terminate).toHaveBeenCalledOnce()
})

test('zips files laid out beforehand', async () => {
  const content = {
    files: [{ path: 'Work/a.html', content: '<p>A</p>' }],
    folders: ['Work'],
    missingImages: 0,
  }

  const archive = await buildArchive({ kind: 'zip', content }, readCat, jobWorker)

  expect(Object.keys(unzipSync(archive.data)).toSorted()).toEqual(['Work/', 'Work/a.html'])
})

test('builds the archive on the main thread when the worker cannot load', async () => {
  const archive = await buildArchive(markdownJob('Text'), readCat, brokenWorker)

  expect(Object.keys(unzipSync(archive.data))).toContain('Work/Plan.md')
})

test('builds the archive on the main thread where workers cannot start', async () => {
  const refused = () => {
    throw new Error('no workers here')
  }

  const archive = await buildArchive(markdownJob('Text'), readCat, refused)

  expect(Object.keys(unzipSync(archive.data))).toContain('Work/Plan.md')
})

test('builds the archive on the main thread when the job fails in the worker', async () => {
  const zipFiles = vi.spyOn(zip, 'zipFiles').mockRejectedValueOnce(new Error('no memory'))
  const worker = jobWorker()

  const archive = await buildArchive(markdownJob('Text'), readCat, () => worker)

  expect(Object.keys(unzipSync(archive.data))).toContain('Work/Plan.md')
  expect(zipFiles).toHaveBeenCalledTimes(2)
  expect(worker.terminate).toHaveBeenCalledOnce()
})

test('fails with the reason when the archive cannot be built at all', async () => {
  vi.spyOn(zip, 'zipFiles').mockRejectedValue(new Error('no memory'))

  await expect(buildArchive(markdownJob('Text'), readCat, jobWorker)).rejects.toThrow('no memory')
})

test('fails when the images cannot be read', async () => {
  const read: AttachmentReader = () => Promise.reject(new Error('no database'))

  const building = buildArchive(markdownJob(`![cat](attachment:${catId})`), read, jobWorker)

  await expect(building).rejects.toThrow('no database')
})
