import { computed } from 'vue'
import { defineStore } from 'pinia'
import type { Notebook } from '@calepin/shared'
import { buildNotebook, touch } from '@/helpers/entities'
import { nowIso } from '@/helpers/clock'
import { cleanNotebookName } from '@/helpers/field_limits'
import { removeNotebook, setDefaultNotebook } from '@/helpers/library_changes'
import { countByNotebook } from '@/helpers/note_filters'
import {
  canMoveNotebook,
  nextChildPosition,
  planSiblingStep,
  type NotebookPlacement,
} from '@/helpers/notebook_tree'
import type { WriteTransaction } from '@/db/writes'
import { useLibraryStore } from './library'

export interface NotebookChanges {
  name?: string
  icon?: string | null
  /** New parent; the notebook goes after its new siblings. */
  parentId?: string | null
}

/**
 * Notebooks: nested tree, default notebook, icons and ordering (SPEC §8.4).
 */
export const useNotebooksStore = defineStore('notebooks', () => {
  const library = useLibraryStore()

  const all = computed(() => library.notebooks)
  const byId = computed(() => new Map(all.value.map((notebook) => [notebook.id, notebook])))
  const defaultNotebook = computed(
    () => all.value.find((notebook) => notebook.is_default) ?? all.value[0] ?? null
  )
  const noteCounts = computed(() => countByNotebook(library.notes))

  /**
   * Creates the default notebook on a fresh local database.
   */
  async function ensureDefault(name: string): Promise<void> {
    const context = library.newContext()
    await library.transact(async (tx) => {
      if ((await tx.all('notebooks')).length > 0) return
      const record = buildNotebook(context, { name, parentId: null, position: 1, isDefault: true })
      await tx.put([{ entity: 'notebooks', record }])
    })
  }

  async function create(input: {
    name: string
    parentId: string | null
    icon?: string | null
  }): Promise<Notebook> {
    const context = library.newContext()
    return library.transact(async (tx) => {
      const all = await tx.all('notebooks')
      // A parent deleted meanwhile (another tab): created at the top level.
      const parentId =
        input.parentId && all.some((item) => item.id === input.parentId) ? input.parentId : null
      const position = nextChildPosition(all, parentId)
      const record = buildNotebook(context, { ...input, parentId, position })
      await tx.put([{ entity: 'notebooks', record }])
      return record
    })
  }

  /**
   * Edits name, icon and parent. A move into the notebook itself or one of
   * its descendants is ignored.
   */
  async function update(id: string, changes: NotebookChanges): Promise<void> {
    await library.transact(async (tx) => {
      const all = await tx.all('notebooks')
      const notebook = all.find((item) => item.id === id)
      if (!notebook) return
      const { parentId, ...rest } = changes
      const next: Partial<Notebook> = {
        ...rest,
        ...(rest.name === undefined ? {} : { name: cleanNotebookName(rest.name) }),
      }
      if (parentId !== undefined && parentId !== notebook.parent_id && canMoveNotebook(all, id, parentId)) {
        const others = all.filter((item) => item.id !== id)
        Object.assign(next, { parent_id: parentId, position: nextChildPosition(others, parentId) })
      }
      await tx.put([{ entity: 'notebooks', record: touch(notebook, next, nowIso()) }])
    })
  }

  /**
   * Writes a placement: the notebook and any renumbered siblings, in one
   * transaction (with their outbox entries).
   */
  function place(
    tx: WriteTransaction,
    all: readonly Notebook[],
    id: string,
    placement: NotebookPlacement
  ): Promise<void> {
    const notebook = all.find((item) => item.id === id)
    if (!notebook || !canMoveNotebook(all, id, placement.parentId)) return Promise.resolve()
    const now = nowIso()
    const changes = { parent_id: placement.parentId, position: placement.position }
    const byId = new Map(all.map((item) => [item.id, item]))
    const siblings = (placement.renumbered ?? []).flatMap(({ id: siblingId, position }) => {
      const sibling = byId.get(siblingId)
      return sibling ? [touch(sibling, { position }, now)] : []
    })
    return tx.put(
      [touch(notebook, changes, now), ...siblings].map((record) => ({
        entity: 'notebooks' as const,
        record,
      }))
    )
  }

  /**
   * Drag-and-drop placement. The cycle check runs again on stored data: the
   * plan was made from the UI snapshot, which another tab may have changed.
   */
  async function move(id: string, placement: NotebookPlacement): Promise<void> {
    await library.transact(async (tx) => place(tx, await tx.all('notebooks'), id, placement))
  }

  /**
   * Moves a notebook one step up or down among its siblings (keyboard
   * reordering), planned on stored data. Resolves to whether it moved.
   */
  async function moveStep(id: string, direction: -1 | 1): Promise<boolean> {
    return library.transact(async (tx) => {
      const all = await tx.all('notebooks')
      const placement = planSiblingStep(all, id, direction)
      if (!placement) return false
      await place(tx, all, id, placement)
      return true
    })
  }

  async function makeDefault(id: string): Promise<void> {
    await library.transact(async (tx) => {
      const changed = setDefaultNotebook(await tx.all('notebooks'), id, nowIso())
      await tx.put(changed.map((record) => ({ entity: 'notebooks' as const, record })))
    })
  }

  /**
   * Deletes a notebook and its subnotebooks; their notes go to the trash.
   */
  async function remove(id: string): Promise<void> {
    await library.transact(async (tx) => {
      const removal = removeNotebook(await tx.all('notebooks'), await tx.all('notes'), id, nowIso())
      await tx.put([
        ...removal.notebooks.map((record) => ({ entity: 'notebooks' as const, record })),
        ...removal.notes.map((record) => ({ entity: 'notes' as const, record })),
      ])
    })
  }

  return {
    all,
    byId,
    defaultNotebook,
    noteCounts,
    ensureDefault,
    create,
    update,
    move,
    moveStep,
    makeDefault,
    remove,
  }
})
