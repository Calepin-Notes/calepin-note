import { onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import { Annotation, EditorSelection, EditorState, Transaction, type Extension } from '@codemirror/state'
import { EditorView, type Command, type KeyBinding, type ViewUpdate } from '@codemirror/view'
import { assistantEnabledExtension, assistantSession, type AssistantSession } from '@/editor/assistant'
import type { ImageInserter } from '@/editor/attachments'
import type { EditorLabels } from '@/editor/facets'
import type { NoteLinkProvider } from '@/editor/note_link_completion'
import { urlTitlesExtension, type UrlTitleFetcher } from '@/editor/url_paste'
import {
  compartments,
  editorExtensions,
  labelsExtension,
  lineNumbersExtension,
  readOnlyExtension,
  shortcutsExtension,
  urlTitleFetcherOf,
  type EditorOptions,
} from '@/editor/setup'
import { tableAt, type TableContext } from '@/editor/tables'
import { wrapModeFacet } from '@/editor/facets'
import { minimalChange } from '@/helpers/text_diff'

/**
 * A CodeMirror editor bound to the open note's draft (SPEC §8.2). The draft
 * stays the source of truth for saving; text changed elsewhere (another
 * tab, a later sync) replaces the editor's content only when it differs.
 */
export interface CodeMirrorBinding {
  noteId: Ref<string | null>
  doc: Ref<string>
  options: Ref<EditorOptions>
  labels: Ref<EditorLabels>
  ariaLabel: Ref<string>
  /** Customisable shortcuts of the editor (SPEC §8.9). */
  keyBindings: Ref<readonly KeyBinding[]>
  links: NoteLinkProvider
  /** Stores image files as attachments of the open note (paste, drop, `/image`). */
  insertImages?: ImageInserter
  /** Reads the title of the page behind a pasted address. */
  fetchUrlTitle?: UrlTitleFetcher
  /** Extensions of the desktop app's plugins (#211); they may come after the mount. */
  pluginExtensions?: Ref<readonly Extension[]>
  onChange: (doc: string) => void
}

export interface SelectionInfo {
  empty: boolean
  /** Viewport coordinates of the selection start, for the floating toolbar. */
  top: number
  left: number
}

const external = Annotation.define<boolean>()

export function useCodeMirror(host: Ref<HTMLElement | null>, binding: CodeMirrorBinding) {
  const view = shallowRef<EditorView | null>(null)
  const selection = ref<SelectionInfo>({ empty: true, top: 0, left: 0 })
  const table = shallowRef<TableContext | null>(null)
  const focused = ref(false)
  /** Line (1-based) of the main cursor. */
  const cursorLine = ref(1)
  /** Session of the AI assistant on a passage, if any. */
  const assistant = shallowRef<AssistantSession | null>(null)

  function readSelection(target: EditorView): SelectionInfo {
    const main = target.state.selection.main
    const coords = main.empty ? null : target.coordsAtPos(main.from)
    return { empty: main.empty || !coords, top: coords?.top ?? 0, left: coords?.left ?? 0 }
  }

  function onUpdate(update: ViewUpdate): void {
    const fromOutside = update.transactions.some((transaction) => transaction.annotation(external))
    if (update.docChanged && !fromOutside) binding.onChange(update.state.doc.toString())
    if (update.docChanged || update.selectionSet || update.focusChanged || update.geometryChanged) {
      focused.value = update.view.hasFocus
      selection.value = readSelection(update.view)
      table.value = tableAt(update.state)
    }
    assistant.value = assistantSession(update.state)
    if (update.selectionSet || update.docChanged)
      cursorLine.value = update.state.doc.lineAt(update.state.selection.main.head).number
  }

  function createState(doc: string): EditorState {
    const setup = {
      labels: binding.labels.value,
      ariaLabel: binding.ariaLabel.value,
      keyBindings: binding.keyBindings.value,
      links: binding.links,
      insertImages: binding.insertImages,
      fetchUrlTitle: binding.fetchUrlTitle,
      pluginExtensions: binding.pluginExtensions?.value,
      onUpdate,
    }
    return EditorState.create({ doc, extensions: editorExtensions(setup, binding.options.value) })
  }

  onMounted(() => {
    if (!host.value) return
    view.value = new EditorView({ parent: host.value, state: createState(binding.doc.value) })
  })

  /** Another note: a fresh state, so undo history never crosses notes. */
  watch(binding.noteId, () => {
    view.value?.setState(createState(binding.doc.value))
    assistant.value = null
  })

  /**
   * Text changed elsewhere (a task checked in the preview, another tab):
   * only the part that differs is replaced, so the cursor stays, and the
   * change is kept out of the undo history.
   */
  watch(binding.doc, (doc) => {
    const current = view.value
    const change = current ? minimalChange(current.state.doc.toString(), doc) : null
    if (!current || !change) return
    current.dispatch({
      changes: change,
      annotations: [external.of(true), Transaction.addToHistory.of(false)],
    })
  })

  watch(
    binding.options,
    (options) =>
      view.value?.dispatch({
        effects: [
          compartments.readOnly.reconfigure(readOnlyExtension(options.readOnly)),
          compartments.lineNumbers.reconfigure(lineNumbersExtension(options.lineNumbers)),
          compartments.wrap.reconfigure(wrapModeFacet.of(options.wrap)),
          compartments.urlTitles.reconfigure(urlTitlesExtension(urlTitleFetcherOf(binding, options))),
          compartments.assistant.reconfigure(assistantEnabledExtension(options.assistant)),
        ],
      }),
    { deep: true }
  )

  watch(binding.keyBindings, (bindings) =>
    view.value?.dispatch({ effects: compartments.shortcuts.reconfigure(shortcutsExtension(bindings)) })
  )

  if (binding.pluginExtensions) {
    watch(binding.pluginExtensions, (extensions) =>
      view.value?.dispatch({ effects: compartments.plugins.reconfigure(extensions) })
    )
  }

  watch([binding.labels, binding.ariaLabel], ([labels, ariaLabel]) =>
    view.value?.dispatch({ effects: compartments.labels.reconfigure(labelsExtension(labels, ariaLabel)) })
  )

  onBeforeUnmount(() => view.value?.destroy())

  /** Runs an editor command (a state command too), then gives the focus back to the editor. */
  function run(command: Command): void {
    const current = view.value
    if (!current) return
    command(current)
    current.focus()
  }

  /** Selects lines `from`–`to` (1-based) and scrolls them into the middle. */
  function revealLines(from: number, to: number): void {
    const current = view.value
    if (!current) return
    const doc = current.state.doc
    const start = doc.line(Math.min(Math.max(from, 1), doc.lines))
    const end = doc.line(Math.min(Math.max(to, from, 1), doc.lines))
    current.dispatch({
      selection: EditorSelection.range(start.from, end.to),
      effects: EditorView.scrollIntoView(start.from, { y: 'center' }),
    })
    current.focus()
  }

  /** Scrolls the cursor's line back into view (the keyboard just covered it). */
  function revealCursor(): void {
    const current = view.value
    current?.dispatch({ effects: EditorView.scrollIntoView(current.state.selection.main.head) })
  }

  /** First visible line (1-based), for scroll sync with the preview. */
  function topLine(): number {
    const current = view.value
    if (!current) return 1
    const block = current.lineBlockAtHeight(current.scrollDOM.scrollTop)
    return current.state.doc.lineAt(block.from).number
  }

  function focus(): void {
    view.value?.focus()
  }

  return {
    view,
    selection,
    table,
    focused,
    cursorLine,
    assistant,
    run,
    focus,
    revealLines,
    revealCursor,
    topLine,
  }
}
