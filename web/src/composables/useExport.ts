import { useI18n } from 'vue-i18n'
import { fullArchiveName, type ExportFile, type ExportLibrary } from '@calepin/shared'
import { readExportLibrary, readNoteExport } from '@/db/export_snapshot'
import { useLocalDatabase } from '@/db/session'
import { buildArchive, buildNoteFile } from '@/export/exporter'
import { downloadBlob } from '@/helpers/download'
import { exportMimeTypes, notebookArchiveName, type ExportFormat } from '@/helpers/export_files'
import { htmlDocument } from '@/helpers/html_document'
import { renderExportHtml } from '@/markdown/export_html'
import { useAttachmentsStore } from '@/stores/attachments'
import { useEditorStore } from '@/stores/editor'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { useExportsStore } from '@/stores/exports'
import { useLibraryStore } from '@/stores/library'
import { useNotebooksStore } from '@/stores/notebooks'
import { useEditorLabels } from './useEditorLabels'

/**
 * Exports of everything, a notebook or a note (SPEC §7, §8.8), built on
 * the device from the local database: they work offline. The open draft
 * is saved first so the export carries the last edits.
 */
export function useExport() {
  const { t, locale } = useI18n()
  const { previewLabels } = useEditorLabels()
  const library = useLibraryStore()
  const notebooks = useNotebooksStore()
  const exports = useExportsStore()
  const attachments = useAttachmentsStore()
  const editor = useEditorStore()
  const plugins = usePluginRegistryStore()

  /** HTML document of a note, in the app's language. */
  async function renderHtml(file: ExportFile): Promise<string> {
    const body = await renderExportHtml(file.note.body, {
      labels: previewLabels.value,
      resolveImage: (id) => attachments.dataUri(id),
      githubSnippets: editor.preferences.githubSnippets,
      plugins: plugins.markdown,
    })
    return htmlDocument({
      title: file.note.title.trim() || t('notes.list.untitled'),
      lang: locale.value,
      body,
    })
  }

  async function snapshot(read: (db: ReturnType<typeof useLocalDatabase>) => Promise<ExportLibrary>) {
    await library.flushPending()
    return read(useLocalDatabase())
  }

  function save(content: BlobPart, fileName: string, type: string): string {
    downloadBlob(new Blob([content], { type }), fileName)
    return fileName
  }

  /** « Exporter tout »: every note in Markdown, in one ZIP. */
  function exportAll(): Promise<void> {
    return exports.run('all', async () => {
      const archive = await buildArchive(await snapshot(readExportLibrary), {
        format: 'markdown',
        renderHtml,
      })
      return save(archive as Uint8Array<ArrayBuffer>, fullArchiveName(new Date()), exportMimeTypes.zip)
    })
  }

  /** A notebook and its sub-notebooks, in one ZIP. */
  function exportNotebook(id: string, format: ExportFormat): Promise<void> {
    return exports.run('notebook', async () => {
      const name = notebooks.byId.get(id)?.name ?? ''
      const archive = await buildArchive(await snapshot(readExportLibrary), {
        format,
        rootNotebookId: id,
        renderHtml,
      })
      return save(
        archive as Uint8Array<ArrayBuffer>,
        notebookArchiveName(name, new Date()),
        exportMimeTypes.zip
      )
    })
  }

  /** One note as a `.md` or `.html` file. */
  function exportNote(id: string, format: ExportFormat): Promise<void> {
    return exports.run('note', async () => {
      const file = await buildNoteFile(await snapshot((db) => readNoteExport(db, id)), id, {
        format,
        renderHtml,
      })
      return file ? save(file.content, file.fileName, exportMimeTypes[format]) : null
    })
  }

  return { exportAll, exportNotebook, exportNote }
}
