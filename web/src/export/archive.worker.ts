import { serveArchiveJob, type ArchiveWorkerScope } from './archive_jobs'

serveArchiveJob(self as unknown as ArchiveWorkerScope)
