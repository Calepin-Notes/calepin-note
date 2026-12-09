import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { planSiblingStep, siblingRank } from '@/helpers/notebook_tree'
import { useNotebooksStore } from '@/stores/notebooks'

/**
 * Keyboard reordering of notebooks (SPEC §8.4: the order set by drag and
 * drop, without a mouse): one step up or down among the siblings. Once the
 * new order is on screen, the moved notebook gets the focus back (its row
 * was moved in the page, which drops the focus) and the move is announced
 * through a live region.
 */
export function useNotebookReorder(focus: (id: string) => void) {
  const { t } = useI18n()
  const notebooks = useNotebooksStore()
  /** Text of the live region announcing the last move. */
  const announcement = ref('')
  /** Notebook being moved, with its place among its siblings before the move. */
  let pending: { id: string; rank: number } | null = null

  watch(
    () => notebooks.all,
    (all) => {
      if (!pending) return
      const rank = siblingRank(all, pending.id)
      const moved = notebooks.byId.get(pending.id)
      if (!rank || !moved || rank.position === pending.rank) return
      pending = null
      focus(moved.id)
      announcement.value = t('notes.notebook.moved', { name: moved.name, ...rank })
    },
    { flush: 'post' }
  )

  /** Moves a notebook one step; nothing happens at either end of its siblings. */
  async function step(id: string, direction: -1 | 1): Promise<void> {
    const rank = siblingRank(notebooks.all, id)
    if (!rank || !planSiblingStep(notebooks.all, id, direction)) return
    pending = { id, rank: rank.position }
    if (!(await notebooks.moveStep(id, direction))) pending = null
  }

  return { announcement, step }
}
