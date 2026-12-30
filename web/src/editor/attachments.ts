import { Facet, StateField, type EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { desktopFileDrop, nativeImageFiles } from '@/helpers/desktop_file_drop'
import { dropsHiddenFiles } from '@/helpers/file_drag'
import { trackItems } from './tracked_items'

/**
 * Images pasted, dropped or picked while editing (SPEC §8.2): the editor
 * hands the files to the app (which resizes and stores them as attachments)
 * and writes the Markdown references it gets back. Without an inserter (the
 * facet is not set) the editor leaves pastes and drops to CodeMirror.
 */
export type ImageInserter = (files: File[]) => Promise<string[]>

/**
 * Positions where files were dropped and whose references are still being
 * prepared (resizing is asynchronous): they follow the edits made meanwhile.
 */
const drops = trackItems<{ id: number; pos: number }>((drop, { changes }) => ({
  ...drop,
  pos: changes.mapPos(drop.pos, 1),
}))
const dropsField = StateField.define<readonly { id: number; pos: number }[]>({
  create: () => [],
  update: drops.update,
})

export const imageInserterFacet = Facet.define<ImageInserter, ImageInserter | null>({
  combine: (values) => values.at(-1) ?? null,
  enables: dropsField,
})

/** Image files of a transfer (clipboard or drop), in order; other files are ignored. */
export function imageFilesOf(files: FileList | readonly File[] | null | undefined): File[] {
  return [...(files ?? [])].filter((file) => file.type.startsWith('image/'))
}

/**
 * Files to hand to the app: the images, or, when the transfer holds none,
 * every file, so that the app can say it is not an image.
 */
export function attachableFilesOf(files: FileList | readonly File[] | null | undefined): File[] {
  const images = imageFilesOf(files)
  return images.length > 0 ? images : [...(files ?? [])]
}

export interface ReferenceInsertion {
  from: number
  insert: string
  /** Cursor after the references. */
  cursor: number
}

/**
 * Where and how to write references at `pos`: each on its own paragraph,
 * moved to a line of its own when text sits before or after in the line.
 */
export function referenceInsertion(
  state: EditorState,
  pos: number,
  references: readonly string[]
): ReferenceInsertion {
  const line = state.doc.lineAt(pos)
  const before = state.sliceDoc(line.from, pos).trim() === '' ? '' : '\n\n'
  const after = state.sliceDoc(pos, line.to).trim() === '' ? '' : '\n\n'
  const core = references.join('\n\n')
  const insert = `${before}${core}${after}`
  return { from: pos, insert, cursor: pos + before.length + core.length + after.length }
}

/** Writes references at `pos` (clamped to the document); the cursor follows them. */
export function insertReferences(view: EditorView, references: readonly string[], pos?: number): void {
  if (references.length === 0 || view.state.readOnly) return
  const at = Math.min(pos ?? view.state.selection.main.head, view.state.doc.length)
  const { from, insert, cursor } = referenceInsertion(view.state, at, references)
  view.dispatch({
    changes: { from, insert },
    selection: { anchor: cursor },
    userEvent: 'input.paste',
    scrollIntoView: true,
  })
}

/**
 * Hands files to the app (they may still be read), then writes the
 * references; false when this editor has no inserter. A drop position follows
 * the edits made while the files are prepared; without one, the references go
 * to the cursor as it is then.
 */
export async function addImages(view: EditorView, files: File[] | Promise<File[]>, pos?: number): Promise<boolean> {
  const inserter = view.state.facet(imageInserterFacet)
  if (!inserter || view.state.readOnly) return false
  if (Array.isArray(files) && files.length === 0) return false
  const id = drops.nextId()
  if (pos !== undefined) view.dispatch({ effects: drops.add.of({ id, pos }) })
  // Files already there reach the app at once, before anything else runs.
  const read = Array.isArray(files) ? files : await files
  const references = read.length > 0 ? await inserter(read) : []
  const anchored = view.state.field(dropsField, false)?.find((drop) => drop.id === id)?.pos
  if (anchored !== undefined) view.dispatch({ effects: drops.remove.of(id) })
  insertReferences(view, references, anchored ?? pos)
  return true
}

/**
 * Opens the system file picker for images; resolves to the chosen files (none
 * when it is cancelled). Must run in a user gesture.
 */
export function pickImages(): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.multiple = true
    input.hidden = true
    // Attached while the picker is open: a detached input may be collected before it answers.
    document.body.append(input)
    const done = (files: File[]) => {
      input.remove()
      resolve(files)
    }
    input.addEventListener('change', () => done(attachableFilesOf(input.files)))
    input.addEventListener('cancel', () => done([]))
    try {
      input.click()
    } catch {
      done([])
    }
  })
}

/**
 * A paste made of files only (a screenshot, a copied image file). With text
 * beside the files (a copy from a word processor or a web page carries an
 * image preview next to its text), the paste is left to CodeMirror.
 */
export function isFileOnlyPaste(data: Pick<DataTransfer, 'types'> | null | undefined): boolean {
  const types = [...(data?.types ?? [])]
  return !types.includes('text/plain') && !types.includes('text/html')
}

/** The files of a drop, those the browser hides included (the desktop app on Linux); null without any. */
function droppedFiles(event: DragEvent): File[] | Promise<File[]> | null {
  const files = attachableFilesOf(event.dataTransfer?.files)
  if (files.length > 0) return files
  const native = desktopFileDrop()
  return native && dropsHiddenFiles(event) ? nativeImageFiles(native) : null
}

/** Paste and drop of files (text pastes and drops are left to CodeMirror); only images become attachments. */
export const imageTransfer = EditorView.domEventHandlers({
  paste(event, view) {
    const files = attachableFilesOf(event.clipboardData?.files)
    if (files.length === 0 || !isFileOnlyPaste(event.clipboardData)) return false
    if (!view.state.facet(imageInserterFacet) || view.state.readOnly) return false
    event.preventDefault()
    void addImages(view, files)
    return true
  },
  drop(event, view) {
    // Checked first: the native side lists a drop only once.
    if (!view.state.facet(imageInserterFacet) || view.state.readOnly) return false
    const files = droppedFiles(event)
    if (!files) return false
    event.preventDefault()
    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? undefined
    void addImages(view, files, pos)
    return true
  },
})
