import { isolateHistory } from '@codemirror/commands'
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import {
  Annotation,
  Facet,
  Prec,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
  type Transaction,
} from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { EditorView, keymap, showTooltip, type Tooltip } from '@codemirror/view'
import { parseGithubPermalink } from '@calepin/shared'
import { nextFocusIndex } from '@/helpers/roving_focus'
import {
  continuesUrl,
  linkFormats,
  linkLabelFromTitle,
  linkMarkdown,
  opensLinkDestination,
  pastedUrlOf,
  standsAloneOnLine,
  standsAsPastedUrl,
  type LinkFormat,
} from '@/helpers/url_paste'
import { editorLabelsFacet } from './facets'

/**
 * Paste of a web address without a selection (SPEC §8.2). The address is
 * written at once, as pasted; the title of its page is asked in the
 * background and, when it comes back and the address was left alone, the
 * address becomes `[Title](url)`. A small group of buttons next to it offers
 * the other formats. Without a title (offline, refused, too slow, no title)
 * the bare address simply stays. Like `dropAnchors` for images, the pasted
 * range follows the edits made meanwhile.
 */
export type UrlTitleFetcher = (url: string) => Promise<string | null>

/** Set while page titles are wanted (a device setting); without it, pastes are left to CodeMirror. */
export const urlTitleFetcherFacet = Facet.define<UrlTitleFetcher, UrlTitleFetcher | null>({
  combine: (values) => values.at(-1) ?? null,
})

export interface PastedLink {
  id: number
  from: number
  to: number
  url: string
  /** Escaped title, once known. */
  label: string | null
  /** The title is still awaited. */
  pending: boolean
  format: LinkFormat
}

interface UrlPasteState {
  links: readonly PastedLink[]
  /** Link whose format choice is on screen. */
  openId: number | null
}

const addLink = StateEffect.define<PastedLink>()
const patchLink = StateEffect.define<Pick<PastedLink, 'id'> & Partial<PastedLink>>()
const openChoice = StateEffect.define<number | null>()
/** Changes made by this extension: they keep the choice open. */
const ownChange = Annotation.define<boolean>()

/** The link after a change; `null` when text was glued to the address, which is then another one. */
function mapLink(link: PastedLink, transaction: Transaction): PastedLink | null {
  const { changes, state } = transaction
  const from = changes.mapPos(link.from, 1)
  const to = changes.mapPos(link.to, -1)
  const typedBefore = changes.mapPos(link.from, -1) < from
  const typedAfter = changes.mapPos(link.to, 1) > to
  const gluedBefore = typedBefore && continuesUrl(state.sliceDoc(Math.max(from - 1, 0), from))
  const gluedAfter = typedAfter && continuesUrl(state.sliceDoc(to, to + 1))
  return gluedBefore || gluedAfter ? null : { ...link, from, to }
}

/** Still written as this extension left it: an edited link is no longer tracked. */
function isIntact(state: EditorState, link: PastedLink): boolean {
  return link.from <= link.to && state.sliceDoc(link.from, link.to) === linkMarkdown(link)
}

function applyEffects(value: UrlPasteState, transaction: Transaction): UrlPasteState {
  return transaction.effects.reduce<UrlPasteState>((current, effect) => {
    if (effect.is(addLink)) return { ...current, links: [...current.links, effect.value] }
    if (effect.is(openChoice)) return { ...current, openId: effect.value }
    if (!effect.is(patchLink)) return current
    const links = current.links.map((link) =>
      link.id === effect.value.id ? { ...link, ...effect.value } : link
    )
    return { ...current, links }
  }, value)
}

function nextState(value: UrlPasteState, transaction: Transaction): UrlPasteState {
  const mapped = transaction.docChanged
    ? value.links.flatMap((link) => mapLink(link, transaction) ?? [])
    : value.links
  // Typing on or moving the cursor dismisses the choice; the default format stays.
  const dismissed = !transaction.annotation(ownChange) && (transaction.docChanged || transaction.selection)
  const next = applyEffects({ links: mapped, openId: dismissed ? null : value.openId }, transaction)
  const links = next.links.filter(
    (link) => isIntact(transaction.state, link) && (link.pending || link.id === next.openId)
  )
  const openId = links.some((link) => link.id === next.openId) ? next.openId : null
  const unchanged =
    openId === value.openId &&
    links.length === value.links.length &&
    links.every((link, index) => link === value.links[index])
  return unchanged ? value : { links, openId }
}

const urlPasteField = StateField.define<UrlPasteState>({
  create: () => ({ links: [], openId: null }),
  update: nextState,
  provide: (field) => showTooltip.compute([field], choiceTooltip),
})

/** Links whose title is awaited or whose choice is open (for tests and the tooltip). */
export function pastedLinks(state: EditorState): readonly PastedLink[] {
  return state.field(urlPasteField, false)?.links ?? []
}

function openLink(state: EditorState): PastedLink | null {
  const value = state.field(urlPasteField, false)
  return value?.links.find((link) => link.id === value.openId) ?? null
}

const literalBlocks = new Set(['FencedCode', 'CodeBlock', 'HTMLBlock', 'CommentBlock', 'LinkReference'])
const literalInlines = new Set(['InlineCode', 'Link', 'Image', 'Autolink', 'URL', 'HTMLTag', 'Comment'])

/** Walks up the syntax tree from the node at the cursor (a parent chain, hence the loop). */
function hasLiteralAncestor(start: SyntaxNode, pos: number): boolean {
  for (let node: SyntaxNode | null = start; node; node = node.parent) {
    if (literalBlocks.has(node.name)) return true
    if (literalInlines.has(node.name) && node.from < pos && pos < node.to) return true
  }
  return false
}

/** Inside code, HTML or an existing link or image: an address pasted there is not a new link. */
export function isLiteralContext(state: EditorState, pos: number): boolean {
  const tree = ensureSyntaxTree(state, pos, 100) ?? syntaxTree(state)
  const sides: readonly (-1 | 1)[] = [-1, 1]
  return sides.some((side) => hasLiteralAncestor(tree.resolveInner(pos, side), pos))
}

/**
 * The address to write as a link when `pasted` is one web address and the
 * cursor stands in ordinary text; `null` when the paste is left alone.
 */
export function urlPasteTarget(state: EditorState, pasted: string): string | null {
  const url = pastedUrlOf(pasted)
  const { main, ranges } = state.selection
  const hasCursor = ranges.length === 1 && main.empty && !state.readOnly
  if (!url || !hasCursor || !state.facet(urlTitleFetcherFacet)) return null
  const line = state.doc.lineAt(main.head)
  if (opensLinkDestination(line.text.slice(0, main.head - line.from))) return null
  // Alone on its line, a GitHub permalink is shown as a code snippet: it stays as pasted.
  if (parseGithubPermalink(url) && standsAloneOnLine(line.text)) return null
  return isLiteralContext(state, main.head) ? null : url
}

const choiceSelector = '[data-testid="url-paste"]'

function choiceButtons(view: EditorView): HTMLButtonElement[] {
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
    effects: [patchLink.of({ id, format }), openChoice.of(null)],
    annotations: ownChange.of(true),
    userEvent: rewrites ? 'input.urlformat' : undefined,
  })
  return true
}

/** Whether the text around a tracked address still lets it become a titled link. */
function standsAsPasted(state: EditorState, link: PastedLink): boolean {
  const line = state.doc.lineAt(link.from)
  return standsAsPastedUrl(state.sliceDoc(line.from, link.from), state.sliceDoc(link.to, line.to))
}

/** Text was typed against the address while its title was awaited: left as is, no longer tracked. */
function forgetLink(view: EditorView, id: number): void {
  const closes = openLink(view.state)?.id === id
  view.dispatch({
    effects: [patchLink.of({ id, pending: false }), ...(closes ? [openChoice.of(null)] : [])],
    annotations: ownChange.of(true),
  })
}

/**
 * The title came back (or did not): writes `[Title](url)` when the address
 * is still as pasted and the titled format still wanted. The rewrite is an
 * undo step of its own: one undo gives the bare address back. Only the first
 * character typed against the address is looked at while typing
 * (`mapLink`): what stands around it is checked again here.
 */
export function resolveUrlTitle(view: EditorView, id: number, title: string | null): void {
  const link = pastedLinks(view.state).find((candidate) => candidate.id === id)
  if (!link) return
  const label = linkLabelFromTitle(title)
  const titled = link.format === 'titled' && label !== null && !view.state.readOnly
  if (titled && !standsAsPasted(view.state, link)) return forgetLink(view, id)
  const format = link.format === 'titled' && !titled ? 'bare' : link.format
  const hadFocus = choiceButtons(view).some((button) => button === document.activeElement)
  view.dispatch({
    changes: titled ? { from: link.from, to: link.to, insert: linkMarkdown({ ...link, label }) } : undefined,
    effects: patchLink.of({ id, label, pending: false, format }),
    annotations: titled ? [ownChange.of(true), isolateHistory.of('full')] : ownChange.of(true),
    userEvent: titled ? 'input.urltitle' : undefined,
  })
  // The choice is drawn again with the new state: the keyboard stays in it.
  if (hadFocus) focusUrlChoice(view)
}

let nextLinkId = 0

/** Writes the address at the cursor, opens the format choice and asks for the title. */
export function pasteUrl(view: EditorView, url: string): boolean {
  const fetcher = view.state.facet(urlTitleFetcherFacet)
  if (!fetcher || view.state.readOnly) return false
  const id = (nextLinkId += 1)
  const from = view.state.selection.main.head
  const to = from + url.length
  const label = view.state.facet(editorLabelsFacet)?.urlPaste.label
  view.dispatch({
    changes: { from, insert: url },
    selection: { anchor: to },
    effects: [
      addLink.of({ id, from, to, url, label: null, pending: true, format: 'titled' }),
      openChoice.of(id),
      ...(label ? [EditorView.announce.of(label)] : []),
    ],
    userEvent: 'input.paste',
    scrollIntoView: true,
  })
  void fetcher(url).then(
    (title) => resolveUrlTitle(view, id, title),
    () => resolveUrlTitle(view, id, null)
  )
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
    'min-h-7 pointer-coarse:min-h-11 cursor-pointer rounded-control px-2 hover:bg-butter aria-pressed:bg-selected aria-pressed:font-semibold disabled:cursor-not-allowed disabled:opacity-60'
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
    'flex items-center gap-1 rounded-control border border-outline bg-cream p-1 text-ui text-cocoa shadow-float'
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', view.state.facet(editorLabelsFacet)?.urlPaste.label ?? '')
  group.dataset.testid = 'url-paste'
  group.addEventListener('keydown', (event) => onChoiceKeydown(view, event))
  group.append(...linkFormats.map((format) => choiceButton(view, link, format)))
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

const urlPasteHandlers = EditorView.domEventHandlers({
  paste(event, view) {
    const url = urlPasteTarget(view.state, event.clipboardData?.getData('text/plain') ?? '')
    if (!url) return false
    event.preventDefault()
    return pasteUrl(view, url)
  },
})

const urlPasteKeymap = Prec.highest(
  keymap.of([
    { key: 'Escape', run: closeUrlChoice },
    { key: 'Alt-F10', run: (view) => Boolean(openLink(view.state)) && focusUrlChoice(view) },
  ])
)

/** Paste of a web address: tracked links, format choice and its keys. */
export function urlPaste(): Extension {
  return [urlPasteField, urlPasteHandlers, urlPasteKeymap]
}

/** The part that follows the device setting: with a fetcher, titles are looked up. */
export function urlTitlesExtension(fetcher: UrlTitleFetcher | null | undefined): Extension {
  return fetcher ? urlTitleFetcherFacet.of(fetcher) : []
}
