import {
  runArchiveJob,
  type Archive,
  type ArchiveJob,
  type FromArchiveWorker,
  type ToArchiveWorker,
} from './archive_jobs'
import type { AttachmentReader } from './exporter'
import { loadZip } from './zip'

export type StartArchiveWorker = () => Worker

/** A file of the app like any other: precached for offline use, allowed by `worker-src 'self'`. */
const startWorker: StartArchiveWorker = () =>
  new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' })

function runInWorker(worker: Worker, job: ArchiveJob, readAttachments: AttachmentReader): Promise<Archive> {
  const send = (message: ToArchiveWorker, transfer: Transferable[] = []) =>
    worker.postMessage(message, { transfer })

  async function sendAttachments(ids: readonly string[]): Promise<void> {
    const files = await readAttachments(ids)
    const buffers = new Set([...files.values()].map(({ bytes }) => bytes.buffer as ArrayBuffer))
    send({ type: 'attachments', files }, [...buffers])
  }

  return new Promise<Archive>((resolve, reject) => {
    const unavailable = () => reject(new Error('The worker did not load or broke down'))
    worker.addEventListener('error', unavailable)
    worker.addEventListener('messageerror', unavailable)
    worker.addEventListener('message', ({ data }: MessageEvent<FromArchiveWorker>) => {
      if (data.type === 'attachments') sendAttachments(data.ids).catch(reject)
      else if (data.type === 'done') resolve(data.archive)
      else reject(new Error(data.message))
    })
    send({ type: 'job', job })
  }).finally(() => worker.terminate())
}

/**
 * Builds an archive in a worker, so that a large export never freezes the
 * app. An export is a safety net (SPEC §7): whatever stops the worker, the
 * archive is built here, slower to react but complete; only a failure here
 * is one of the export.
 */
export async function buildArchive(
  job: ArchiveJob,
  readAttachments: AttachmentReader,
  start: StartArchiveWorker = startWorker
): Promise<Archive> {
  // Without a service worker, neither the worker nor fflate can load once offline.
  loadZip().catch(() => undefined)
  try {
    return await runInWorker(start(), job, readAttachments)
  } catch {
    return runArchiveJob(job, readAttachments)
  }
}
