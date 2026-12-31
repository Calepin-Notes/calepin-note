import { Prec, type EditorState, type Extension } from '@codemirror/state'
import { showTooltip, type EditorView, type Tooltip } from '@codemirror/view'
import { codeMirrorKey } from '@/helpers/key_display'
import { nextFocusIndex } from '@/helpers/roving_focus'
import { toolbarKey } from '@/helpers/shortcuts'
import { linkMarkdown, type LinkFormat } from '@/helpers/url_paste'
import { editorLabelsFacet } from './facets'
import { appKeymap, claimShortcuts } from './plugin_keys'
import {
  openChoice,
  openLink,
  ownChange,
  pasted,
  pastedLinks,
  urlPasteField,
  type PastedLink,
} from './url_paste_links'

/** The small group of buttons next to a pasted address, one per format on offer (SPEC §8.2). */
const choiceSelector = '[data-testid="url-paste"]'

export function choiceButtons(view: EditorView): HTMLButtonElement[] {
  return [...view.dom.querySelectorAll<HTMLButtonElement>(`${choiceSelector} button:not(:disabled)`)]
}

/** Alt+F10: moves the keyboard into the format choice. */
export function focusUrlChoice(view: EditorView): boolean {
  const buttons = choiceButtons(view)
  const target = buttons.find((button) => button.getAttribute('aria-pressed') === 'true') ?? buttons[0]
  target?.focus()
  return Boolean(target)
}

/** Escape: closes the format choice and keeps the current format. */
export function closeUrlChoice(view: EditorView): boolean {
  if (!openLink(view.state)) return false
  view.dispatch({ effects: openChoice.of(null) })
  return true
}

/** Rewrites a pasted address in another format and closes the choice. */
export function setLinkFormat(view: EditorView, id: number, format: LinkFormat): boolean {
  const link = pastedLinks(view.state).find((candidate) => candidate.id === id)
  if (!link || view.state.readOnly) return false
  const insert = linkMarkdown({ ...link, format })
  const rewrites = insert !== view.state.sliceDoc(link.from, link.to)
  view.dispatch({
    changes: rewrites ? { from: link.from, to: link.to, insert } : undefined,
    effects: [pasted.patch.of({ id, format }), openChoice.of(null)],
    annotations: ownChange.of(true),
    userEvent: rewrites ? 'input.urlformat' : undefined,
  })
  return true
}

function onChoiceKeydown(view: EditorView, event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    closeUrlChoice(view)
    view.focus()
    return
  }
  const buttons = choiceButtons(view)
  const current = buttons.findIndex((button) => button === document.activeElement)
  const next = nextFocusIndex(current, buttons.length, event.key, 'horizontal')
  if (next === null) return
  event.preventDefault()
  buttons[next]?.focus()
}

function choiceButton(view: EditorView, link: PastedLink, format: LinkFormat): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.textContent = view.state.facet(editorLabelsFacet)?.urlPaste[format] ?? format
  button.dataset.format = format
  button.setAttribute('aria-pressed', String(link.format === format))
  // No title to offer once the lookup came back empty.
  button.disabled = format === 'titled' && !link.pending && link.label === null
  button.className =
    'min-h-7 pointer-coarse:min-h-11 cursor-pointer rounded-control px-2 hover:bg-hover aria-pressed:bg-selected aria-pressed:font-semibold disabled:cursor-not-allowed disabled:opacity-60'
  // Keep the editor's selection and focus while clicking.
  button.addEventListener('mousedown', (event) => event.preventDefault())
  button.addEventListener('click', () => {
    setLinkFormat(view, link.id, format)
    view.focus()
  })
  return button
}

function buildChoice(view: EditorView, link: PastedLink): HTMLElement {
  const group = document.createElement('div')
  group.className =
    'flex items-center gap-1 rounded-control border border-line bg-page p-1 text-sm text-ink shadow-float'
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', view.state.facet(editorLabelsFacet)?.urlPaste.label ?? '')
  group.dataset.testid = 'url-paste'
  group.addEventListener('keydown', (event) => onChoiceKeydown(view, event))
  group.append(...link.formats.map((format) => choiceButton(view, link, format)))
  return group
}

function choiceTooltip(state: EditorState): Tooltip | null {
  const link = openLink(state)
  if (!link || state.readOnly) return null
  return {
    pos: link.from,
    above: true,
    strictSide: false,
    create: (view) => ({ dom: buildChoice(view, link) }),
  }
}

const choiceKeymap = Prec.highest([
  appKeymap([
    { key: 'Escape', run: closeUrlChoice },
    { key: codeMirrorKey(toolbarKey), run: (view) => Boolean(openLink(view.state)) && focusUrlChoice(view) },
  ]),
  // No plugin may take the way to the toolbars either.
  claimShortcuts([toolbarKey]),
])

/** The format choice and its keys. */
export function urlChoice(): Extension {
  return [showTooltip.compute([urlPasteField], choiceTooltip), choiceKeymap]
}
