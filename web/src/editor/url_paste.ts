import { isolateHistory } from '@codemirror/commands'
import { Facet, type EditorState, type Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  allowsTitleLookup,
  linkFormats,
  linkLabelFromTitle,
  linkMarkdown,
  standsAsPastedUrl,
} from '@/helpers/url_paste'
import { editorLabelsFacet } from './facets'
import { choiceButtons, focusUrlChoice, urlChoice } from './url_paste_choice'
import {
  openChoice,
  openLink,
  ownChange,
  pasted,
  pastedLinks,
  urlPasteField,
  type PastedLink,
} from './url_paste_links'
import { urlPasteTarget } from './url_paste_target'

/**
 * Paste of a web address without a selection (SPEC §8.2). The address is
 * written at once, as pasted; the title of its page is asked in the
 * background and, when it comes back and the address was left alone, the
 * address becomes `[Title](url)`. A small group of buttons next to it offers
 * the other formats. Without a title (offline, refused, too slow, no title)
 * the bare address simply stays. The pasted range follows the edits made
 * meanwhile (`url_paste_links.ts`). The title of an address with a query
 * string is never asked: only the other formats are offered.
 */
export type UrlTitleFetcher = (url: string) => Promise<string | null>

/** Set while page titles are wanted (a device setting); without it, pastes are left to CodeMirror. */
export const urlTitleFetcherFacet = Facet.define<UrlTitleFetcher, UrlTitleFetcher | null>({
  combine: (values) => values.at(-1) ?? null,
})

/** Whether the text around a tracked address still lets it become a titled link. */
function standsAsPasted(state: EditorState, link: PastedLink): boolean {
  const line = state.doc.lineAt(link.from)
  return standsAsPastedUrl(state.sliceDoc(line.from, link.from), state.sliceDoc(link.to, line.to))
}

/** Text was typed against the address while its title was awaited: left as is, no longer tracked. */
function forgetLink(view: EditorView, id: number): void {
  const closes = openLink(view.state)?.id === id
  view.dispatch({
    effects: [pasted.patch.of({ id, pending: false }), ...(closes ? [openChoice.of(null)] : [])],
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
    effects: pasted.patch.of({ id, label, pending: false, format }),
    annotations: titled ? [ownChange.of(true), isolateHistory.of('full')] : ownChange.of(true),
    userEvent: titled ? 'input.urltitle' : undefined,
  })
  // The choice is drawn again with the new state: the keyboard stays in it.
  if (hadFocus) focusUrlChoice(view)
}

/** How a pasted address starts: titled as soon as its title is known, bare when it may not be looked up. */
function newLink(url: string, from: number): PastedLink {
  const base = { id: pasted.nextId(), from, to: from + url.length, url, label: null }
  return allowsTitleLookup(url)
    ? { ...base, pending: true, format: 'titled', formats: linkFormats }
    : {
        ...base,
        pending: false,
        format: 'bare',
        formats: linkFormats.filter((format) => format !== 'titled'),
      }
}

/** Writes the address at the cursor, opens the format choice and asks for the title when it may be. */
export function pasteUrl(view: EditorView, url: string): boolean {
  const fetcher = view.state.facet(urlTitleFetcherFacet)
  if (!fetcher || view.state.readOnly) return false
  const link = newLink(url, view.state.selection.main.head)
  const label = view.state.facet(editorLabelsFacet)?.urlPaste.label
  view.dispatch({
    changes: { from: link.from, insert: url },
    selection: { anchor: link.to },
    effects: [pasted.add.of(link), openChoice.of(link.id), ...(label ? [EditorView.announce.of(label)] : [])],
    userEvent: 'input.paste',
    scrollIntoView: true,
  })
  if (!link.pending) return true
  void fetcher(url).then(
    (title) => resolveUrlTitle(view, link.id, title),
    () => resolveUrlTitle(view, link.id, null)
  )
  return true
}

const urlPasteHandlers = EditorView.domEventHandlers({
  paste(event, view) {
    if (!view.state.facet(urlTitleFetcherFacet)) return false
    const url = urlPasteTarget(view.state, event.clipboardData?.getData('text/plain') ?? '')
    if (!url) return false
    event.preventDefault()
    return pasteUrl(view, url)
  },
})

/** Paste of a web address: tracked links, format choice and its keys. */
export function urlPaste(): Extension {
  return [urlPasteField, urlPasteHandlers, urlChoice()]
}

/** The part that follows the device setting: with a fetcher, titles are looked up. */
export function urlTitlesExtension(fetcher: UrlTitleFetcher | null | undefined): Extension {
  return fetcher ? urlTitleFetcherFacet.of(fetcher) : []
}
