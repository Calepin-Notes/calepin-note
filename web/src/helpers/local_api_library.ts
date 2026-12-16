import { defaultNotebook, matchNotebook } from '@calepin/shared'
import type { Notebook, RenderedTemplate, Template } from '@calepin/shared'
import type { CreateNoteInput } from './local_api_input'
import { LocalApiError } from './local_api_routes'

/**
 * Rules of the local HTTP server's writes (SPEC §8.10) that need no
 * database: the notebook a reference names, the fields a template gives.
 */

/**
 * The notebook `reference` names (id, or name with case and spaces
 * ignored, as the MCP tools); without a reference, the default notebook.
 * Missing: 404; several with that name: 422, the script must pass an id.
 */
export function resolveNotebook(notebooks: readonly Notebook[], reference: string | undefined): Notebook {
  if (reference === undefined) {
    const shaped = notebooks.map((notebook) => ({ ...notebook, isDefault: notebook.is_default }))
    const found = defaultNotebook(shaped)
    if (!found) throw new LocalApiError(422, 'no_notebook')
    return notebooks.find((notebook) => notebook.id === found.id) ?? found
  }
  const match = matchNotebook(notebooks, reference)
  if (match.kind === 'missing') throw new LocalApiError(404, 'notebook_not_found')
  if (match.kind === 'ambiguous') {
    throw new LocalApiError(422, 'ambiguous_notebook', {
      candidates: match.candidates.map((notebook) => notebook.id),
    })
  }
  return match.notebook
}

/**
 * Fields of a new note as `templates.createNote` takes them: what the
 * request gives wins, a template (when named) fills the rest, as the MCP
 * `create_note`. The template's notebook path only counts when the request
 * names no notebook.
 */
export function newNoteFields(
  input: CreateNoteInput,
  template: Template | null,
  rendered: RenderedTemplate | null
) {
  return {
    title: input.title ?? (rendered && template ? rendered.title || template.title : ''),
    body: input.body ?? rendered?.body ?? '',
    tags: input.tags ?? rendered?.tags ?? [],
    status: input.status ?? rendered?.status ?? null,
    notebook: input.notebook === undefined ? (rendered?.notebook ?? null) : null,
  } satisfies RenderedTemplate
}
