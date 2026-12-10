import { Facet, StateEffect, StateField, type EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'

/**
 * Images pasted, dropped or picked while editing (SPEC §8.2): the editor
 * hands the files to the app (which resizes and stores them as attachments)
 * and writes the Markdown references it gets back. Without an inserter (the
 * facet is not set) the editor leaves pastes and drops to CodeMirror.
 */
export type ImageInserter = (files: File[]) => Promise<string[]>

const setAnchor = StateEffect.define<{ id: number; pos: number | null }>()

/**
 * Positions where files were dropped and whose references are still being
 * prepared (resizing is asynchronous): they follow the edits made meanwhile.
 */
const dropAnchors = StateField.define<ReadonlyMap<number, number>>({
  create: () => new Map(),
  update(anchors, transaction) {
    let next = anchors
    if (transaction.docChanged && anchors.size > 0) {
      next = new Map([...anchors].map(([id, pos]) => [id, transaction.changes.mapPos(pos, 1)]))
    }
    for (const effect of transaction.effects) {
      if (!effect.is(setAnchor)) continue
      const copy = new Map(next)
      if (effect.value.pos === null) copy.delete(effect.value.id)
      else copy.set(effect.value.id, effect.value.pos)
      next = copy
    }
    return next
  },
})

export const imageInserterFacet = Facet.define<ImageInserter, ImageInserter | null>({
  combine: (values) => values.at(-1) ?? null,
  enables: dropAnchors,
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

let nextAnchorId = 0

/**
 * Hands files to the app, then writes the references; false when this editor
 * has no inserter. A drop position follows the edits made while the files are
 * prepared; without one, the references go to the cursor as it is then.
 */
export async function addImages(view: EditorView, files: File[], pos?: number): Promise<boolean> {
  const inserter = view.state.facet(imageInserterFacet)
  if (!inserter || view.state.readOnly || files.length === 0) return false
  const id = (nextAnchorId += 1)
  if (pos !== undefined) view.dispatch({ effects: setAnchor.of({ id, pos }) })
  const references = await inserter(files)
  const anchored = view.state.field(dropAnchors, false)?.get(id)
  if (anchored !== undefined) view.dispatch({ effects: setAnchor.of({ id, pos: null }) })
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
    const files = attachableFilesOf(event.dataTransfer?.files)
    if (files.length === 0 || !view.state.facet(imageInserterFacet) || view.state.readOnly) return false
    event.preventDefault()
    const pos = view.posAtCoords({ x: event.clientX, y: event.clientY }) ?? undefined
    void addImages(view, files, pos)
    return true
  },
})
