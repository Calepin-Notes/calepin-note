import { brand } from "../brand.js";
import { formatIsoDay } from "./date_format.js";
import {
  maxFileNameBytes,
  safeFileName,
  truncateUtf8,
} from "./export_names.js";
import type { ExportFile } from "./export_layout.js";
import { noteFrontMatter, noteMarkdown } from "./front_matter.js";

/**
 * Names and contents shared by the two ZIP exports (SPEC §7, §8.8, §9):
 * the client's offline « Exporter tout » and the server's full account
 * export (`GET /api/export`). Both write a note's `.md` file and file its
 * images with these helpers; the client then turns the `attachment:<id>`
 * links into relative paths, the server keeps them as stored.
 */

/** `.md` file of a laid out note: YAML front matter then the body as stored. */
export function exportFileMarkdown(file: ExportFile): string {
  return noteMarkdown(
    noteFrontMatter(file.note, { notebook: file.notebook, tags: file.tags }),
    file.note.body,
  );
}

/** Offline « Exporter tout »: `<brand slug>-export-YYYY-MM-DD.zip`. */
export function fullArchiveName(now: Date): string {
  return `${brand.slug}-export-${formatIsoDay(now)}.zip`;
}

/** Full account export from the server: `<brand slug>-account-YYYY-MM-DD.zip`. */
export function accountArchiveName(now: Date): string {
  return `${brand.slug}-account-${formatIsoDay(now)}.zip`;
}

/**
 * Top-level entries of the account archive. The Markdown tree sits in its
 * own folder, laid out exactly like the offline export, so a notebook
 * named « attachments » or « account.json » never collides with them.
 */
export const accountArchiveEntries = {
  notes: "notes",
  attachments: "attachments",
  manifest: "account.json",
} as const;

/** Path of a laid out note (or folder) inside the account archive. */
export function accountArchiveNotePath(path: string): string {
  return `${accountArchiveEntries.notes}/${path}`;
}

/** Extension of a file name with its dot, or an empty string. */
function extensionOf(filename: string): string {
  return /\.[a-z0-9]{1,8}$/i.exec(filename)?.[0] ?? "";
}

/**
 * Safe name of an attachment's file. A long name is cut before its
 * extension: without it, no tool (nor our import) knows the file is an image.
 */
function attachmentFileName(filename: string): string {
  const extension = extensionOf(filename);
  const stem = filename.slice(0, filename.length - extension.length);
  const room = maxFileNameBytes - extension.length;
  return safeFileName(
    `${truncateUtf8(stem.toWellFormed(), room)}${extension}`,
  );
}

/**
 * Path of an attachment's file: `attachments/<id>/<safe file name>`. The
 * id folder keeps names unique and maps the `attachment:<id>` links of the
 * notes to their file.
 */
export function archiveAttachmentPath(attachment: {
  id: string;
  filename: string;
}): string {
  return `${accountArchiveEntries.attachments}/${attachment.id}/${attachmentFileName(attachment.filename)}`;
}
