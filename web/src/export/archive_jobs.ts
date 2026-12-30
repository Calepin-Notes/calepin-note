import type { ExportLibrary } from '@calepin/shared'
import type { ArchivedAttachment } from './attachment_files'
import { markdownContent, type ArchiveContent, type AttachmentReader } from './exporter'
import { zipFiles } from './zip'

/**
 * The heavy part of an export (issue #22): laying Markdown out and zipping.
 * Runs in a worker (`archive.worker.ts`), or on the main thread when there
 * is none. The worker reads no file: it asks for the images it needs.
 */
export type ArchiveJob =
  | { kind: 'markdown'; library: ExportLibrary; rootNotebookId: string | null }
  | { kind: 'zip'; content: ArchiveContent }

export interface Archive {
  data: Uint8Array
  /** Images shown by the notes whose file could not be added. */
  missingImages: number
}

/** Main thread to worker: the job, then the images asked for. */
export type ToArchiveWorker =
  { type: 'job'; job: ArchiveJob } | { type: 'attachments'; files: ReadonlyMap<string, ArchivedAttachment> }

/** Worker to main thread: the images it needs, then the archive or why there is none. */
export type FromArchiveWorker =
  | { type: 'attachments'; ids: readonly string[] }
  | { type: 'done'; archive: Archive }
  | { type: 'failed'; message: string }

export async function runArchiveJob(job: ArchiveJob, readAttachments: AttachmentReader): Promise<Archive> {
  const content =
    job.kind === 'zip' ? job.content : await markdownContent(job.library, job.rootNotebookId, readAttachments)
  return { data: await zipFiles(content.files, content.folders), missingImages: content.missingImages }
}

/** The side of the worker its code uses (the DOM types have no worker scope). */
export interface ArchiveWorkerScope {
  postMessage: (message: FromArchiveWorker, options?: { transfer: Transferable[] }) => void
  addEventListener: (type: 'message', listener: (event: MessageEvent<ToArchiveWorker>) => void) => void
}

/** Answers one job, then the worker has nothing left to do: its owner ends it. */
export function serveArchiveJob(scope: ArchiveWorkerScope): void {
  let receive: (files: ReadonlyMap<string, ArchivedAttachment>) => void = () => undefined
  const askAttachments: AttachmentReader = (ids) =>
    new Promise((resolve) => {
      receive = resolve
      scope.postMessage({ type: 'attachments', ids })
    })

  async function answer(job: ArchiveJob): Promise<void> {
    try {
      const archive = await runArchiveJob(job, askAttachments)
      scope.postMessage({ type: 'done', archive }, { transfer: [archive.data.buffer as ArrayBuffer] })
    } catch (error) {
      scope.postMessage({ type: 'failed', message: error instanceof Error ? error.message : String(error) })
    }
  }

  scope.addEventListener('message', ({ data }) => {
    if (data.type === 'job') void answer(data.job)
    else receive(data.files)
  })
}
