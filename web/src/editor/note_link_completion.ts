import { Facet } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { noteHeadings } from '@/markdown/headings'
import { hasExactTitle, parseLinkQuery, rankNotes, type LinkQuery } from '@/helpers/note_link_query'
import { noteLinkMarkdown, type NoteLinkTarget } from '@/helpers/note_links'
import { editorLabelsFacet } from './facets'

/**
 * Links between notes by « [[ » (SPEC §8.2): matching notes with a preview,
 * headings after « # », lines after « : », and a choice to create the note
 * when it does not exist (it is created, linked and opened). The notes come
 * without their bodies (the note list's summaries): a body is read only for
 * the preview being shown or the headings asked for.
 */
export interface LinkableNote {
  id: string
  title: string
  updated_at: string
  trashed_at: string | null
}

export interface NoteLinkProvider {
  notes: () => readonly LinkableNote[]
  /** Stored body of a note (empty when it is gone). */
  body: (id: string) => Promise<string>
  /**
   * Starts creating a note with this title (it opens once saved) and returns
   * its id at once, or `null` when no notebook can hold it. Knowing the id
   * before the write lets the link go in right away: no await, so no stale
   * position and no risk of writing into another note.
   */
  create: (title: string) => string | null
  /** Text of a note without a title. */
  untitled: () => string
}

export const noteLinkProviderFacet = Facet.define<NoteLinkProvider, NoteLinkProvider | null>({
  combine: (values) => values.at(-1) ?? null,
})

/** Replaces `[[query` (and an auto-closed `]]` after it) with the link. */
function insertLink(view: EditorView, from: number, to: number, markdown: string): void {
  const end = view.state.sliceDoc(to, to + 2) === ']]' ? to + 2 : to
  view.dispatch({
    changes: { from, to: end, insert: markdown },
    selection: { anchor: from + markdown.length },
    userEvent: 'input.complete',
  })
}

function previewElement(body: () => Promise<string>): () => Promise<HTMLElement> {
  return async () => {
    const element = document.createElement('div')
    element.className = 'cm-note-preview'
    element.textContent = (await body()).split('\n').slice(0, 8).join('\n')
    return element
  }
}

function targetOf(query: LinkQuery): NoteLinkTarget {
  return query.lines ? { kind: 'lines', ...query.lines } : { kind: 'note' }
}

function noteOption(note: LinkableNote, query: LinkQuery, provider: NoteLinkProvider): Completion {
  const title = note.title || provider.untitled()
  return {
    label: title,
    detail: query.lines ? `:${query.lines.from}` : undefined,
    info: previewElement(() => provider.body(note.id)),
    apply: (view, _completion, from, to) =>
      insertLink(view, from, to, noteLinkMarkdown(title, { noteId: note.id, target: targetOf(query) })),
  }
}

function headingOptions(note: LinkableNote, body: string, query: LinkQuery, untitled: string): Completion[] {
  const wanted = (query.heading ?? '').toLowerCase()
  return noteHeadings(body)
    .filter((heading) => heading.text.toLowerCase().includes(wanted))
    .map((heading) => ({
      label: `${note.title || untitled} › ${heading.text}`,
      apply: (view: EditorView, _completion: Completion, from: number, to: number) =>
        insertLink(
          view,
          from,
          to,
          noteLinkMarkdown(heading.text, { noteId: note.id, target: { kind: 'heading', slug: heading.slug } })
        ),
    }))
}

function createOption(provider: NoteLinkProvider, title: string, label: string): Completion {
  return {
    label,
    type: 'keyword',
    apply: (view, _completion, from, to) => {
      const id = provider.create(title)
      if (id) insertLink(view, from, to, noteLinkMarkdown(title, { noteId: id, target: { kind: 'note' } }))
    },
  }
}

/** Headings of the best match, read from its stored body. */
async function headingsOf(provider: NoteLinkProvider, query: LinkQuery): Promise<Completion[]> {
  const [note] = rankNotes(provider.notes(), query.title, 1)
  return note ? headingOptions(note, await provider.body(note.id), query, provider.untitled()) : []
}

export async function noteLinkCompletions(context: CompletionContext): Promise<CompletionResult | null> {
  const provider = context.state.facet(noteLinkProviderFacet)
  const match = context.matchBefore(/\[\[[^\]\n]*$/)
  if (!provider || !match) return null
  const query = parseLinkQuery(match.text.slice(2))
  const notes = provider.notes()
  const options =
    query.heading === null
      ? rankNotes(notes, query.title).map((note) => noteOption(note, query, provider))
      : await headingsOf(provider, query)
  const labels = context.state.facet(editorLabelsFacet)
  const canCreate = query.heading === null && query.title !== '' && !hasExactTitle(notes, query.title)
  if (canCreate && labels) options.push(createOption(provider, query.title, labels.createNote(query.title)))
  return { from: match.from, options, filter: false }
}
