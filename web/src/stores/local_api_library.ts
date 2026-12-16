import { defineStore } from 'pinia'
import type { PastelToken } from '@calepin/shared/brand'
import { buildTag } from '@/helpers/entities'
import { resolveNotebook } from '@/helpers/local_api_library'
import { LocalApiError } from '@/helpers/local_api_routes'
import { notebookView, tagView, templateView } from '@/helpers/local_api_views'
import { pastelForId } from '@/helpers/pastel'
import { findTagByName } from '@/helpers/tags'
import { useLibraryStore } from './library'
import { useNotebooksStore } from './notebooks'
import { useTagsStore } from './tags'
import { useTemplatesStore } from './templates'

/**
 * The notebook, tag and template routes of the desktop app's local HTTP
 * server (SPEC §8.10), on the local database like the note routes
 * (`local_api_notes`).
 */
export const useLocalApiLibraryStore = defineStore('localApiLibrary', () => {
  const library = useLibraryStore()
  const notebooks = useNotebooksStore()
  const tags = useTagsStore()
  const templates = useTemplatesStore()

  function listNotebooks() {
    return { notebooks: library.notebooks.map(notebookView) }
  }

  /** A notebook at the top level, or inside the notebook `parent` names. */
  async function createNotebook(input: { name: string; parent?: string }) {
    const parentId = input.parent === undefined ? null : resolveNotebook(library.notebooks, input.parent).id
    return notebookView(await notebooks.create({ name: input.name, parentId }))
  }

  async function renameNotebook(id: string, name: string) {
    if (!library.notebooks.some((notebook) => notebook.id === id)) throw new LocalApiError(404, 'not_found')
    await notebooks.update(id, { name })
    const renamed = await library.transact((tx) => tx.get('notebooks', id))
    if (!renamed) throw new LocalApiError(404, 'not_found')
    return notebookView(renamed)
  }

  function listTags() {
    return { tags: tags.all.map(tagView) }
  }

  /** A new tag; names are unique, ignoring case (409 for a taken one). */
  async function createTag(input: { name: string; color?: PastelToken }) {
    const fresh = buildTag(library.newContext(), input.name, 'mint')
    const tag = { ...fresh, color: input.color ?? pastelForId(fresh.id) }
    await library.transact(async (tx) => {
      const taken = findTagByName(await tx.all('tags'), input.name)
      if (taken) throw new LocalApiError(409, 'name_taken', { tag: tagView(taken) })
      await tx.put([{ entity: 'tags', record: tag }])
    })
    return tagView(tag)
  }

  function listTemplates() {
    return { templates: templates.all.map(templateView) }
  }

  return { listNotebooks, createNotebook, renameNotebook, listTags, createTag, listTemplates }
})
