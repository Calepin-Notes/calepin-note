import { Annotation, StateEffect, StateField, type EditorState, type Transaction } from '@codemirror/state'
import { continuesUrl, linkMarkdown, type LinkFormat } from '@/helpers/url_paste'
import { trackItems } from './tracked_items'

/**
 * Addresses pasted a moment ago (SPEC §8.2): those whose title is awaited,
 * which follow the edits made meanwhile, and the one whose format choice is
 * on screen.
 */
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
  /** Formats on offer: without a lookup, there is no title to write. */
  formats: readonly LinkFormat[]
}

interface UrlPasteState {
  links: readonly PastedLink[]
  /** Link whose format choice is on screen. */
  openId: number | null
}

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

export const pasted = trackItems<PastedLink>(mapLink)
export const openChoice = StateEffect.define<number | null>()
/** Changes made by this extension: they keep the choice open. */
export const ownChange = Annotation.define<boolean>()

/** Still written as this extension left it: an edited link is no longer tracked. */
function isIntact(state: EditorState, link: PastedLink): boolean {
  return link.from <= link.to && state.sliceDoc(link.from, link.to) === linkMarkdown(link)
}

function nextState(value: UrlPasteState, transaction: Transaction): UrlPasteState {
  // Typing on or moving the cursor dismisses the choice; the default format stays.
  const dismissed = !transaction.annotation(ownChange) && (transaction.docChanged || transaction.selection)
  const asked = transaction.effects.findLast((effect) => effect.is(openChoice))
  const wanted = asked ? asked.value : dismissed ? null : value.openId
  const links = pasted
    .update(value.links, transaction)
    .filter((link) => isIntact(transaction.state, link) && (link.pending || link.id === wanted))
  const openId = links.some((link) => link.id === wanted) ? wanted : null
  const unchanged =
    openId === value.openId &&
    links.length === value.links.length &&
    links.every((link, index) => link === value.links[index])
  return unchanged ? value : { links, openId }
}

export const urlPasteField = StateField.define<UrlPasteState>({
  create: () => ({ links: [], openId: null }),
  update: nextState,
})

/** Links whose title is awaited or whose choice is open (for tests and the tooltip). */
export function pastedLinks(state: EditorState): readonly PastedLink[] {
  return state.field(urlPasteField, false)?.links ?? []
}

/** The link whose format choice is on screen. */
export function openLink(state: EditorState): PastedLink | null {
  const value = state.field(urlPasteField, false)
  return value?.links.find((link) => link.id === value.openId) ?? null
}
