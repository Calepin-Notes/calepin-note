import { formatIsoDay, safeFileName } from '@calepin/shared'

/**
 * Names and types of the files the export downloads (SPEC §7, §8.8).
 */
export const exportFormats = ['markdown', 'html'] as const
export type ExportFormat = (typeof exportFormats)[number]

export const exportExtensions: Record<ExportFormat, string> = { markdown: '.md', html: '.html' }

export const exportMimeTypes: Record<ExportFormat | 'zip', string> = {
  markdown: 'text/markdown;charset=utf-8',
  html: 'text/html;charset=utf-8',
  zip: 'application/zip',
}

/** One notebook: `<notebook name>-YYYY-MM-DD.zip`. */
export function notebookArchiveName(name: string, now: Date): string {
  return `${safeFileName(name)}-${formatIsoDay(now)}.zip`
}

/** Last segment of an archive path: the name of a single downloaded file. */
export function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

/**
 * File name of a `Content-Disposition: attachment; filename="…"` header
 * (quoted or not), reduced to its last segment; `null` when absent.
 */
export function dispositionFileName(header: string | null): string | null {
  const match = /filename\s*=\s*(?:"([^"]*)"|([^;\s]+))/i.exec(header ?? '')
  const name = match?.[1] ?? match?.[2] ?? ''
  const base = baseName(name.replaceAll('\\', '/')).trim()
  return base === '' ? null : base
}
