import { getCurrentScope, onScopeDispose, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { canStepInTree, planSiblingStep, siblingRank, type NotebookNode } from '@/helpers/notebook_tree'
import { useNotebooksStore } from '@/stores/notebooks'

/** Longest wait (ms) for a stored move to show before it is forgotten. */
export const pendingMoveTimeout = 2000

/** Notebook being moved, with its place among its siblings before the move. */
interface PendingMove {
  id: string
  rank: number
  /** The move's transaction is done: the next list seen shows its outcome. */
  settled: boolean
}

/**
 * Keyboard reordering of notebooks (SPEC §8.4: the order set by drag and
 * drop, without a mouse): one step up or down among the siblings the tree
 * shows (`shown`). Once the new order is on screen, the moved notebook gets
 * the focus back (its row was moved in the page, which drops the focus) and
 * the move is announced through a live region. A move whose order never
 * shows (put back by a sync at once) is forgotten, so it never takes the
 * focus later.
 */
export function useNotebookReorder(focus: (id: string) => void, shown: () => readonly NotebookNode[]) {
  const { t } = useI18n()
  const notebooks = useNotebooksStore()
  /** Text of the live region announcing the last move. */
  const announcement = ref('')
  let pending: PendingMove | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  function forget(move: PendingMove): void {
    if (pending !== move) return
    pending = null
    clearTimeout(timer)
  }

  watch(
    () => notebooks.all,
    (all) => {
      const move = pending
      if (!move) return
      const rank = siblingRank(all, move.id)
      const moved = notebooks.byId.get(move.id)
      if (!rank || !moved || rank.position === move.rank) {
        if (move.settled) forget(move)
        return
      }
      forget(move)
      focus(moved.id)
      announcement.value = t('notes.notebook.moved', { name: moved.name, ...rank })
    },
    { flush: 'post' }
  )
  if (getCurrentScope()) onScopeDispose(() => clearTimeout(timer))

  /** Moves a notebook one step; nothing happens at either end of its shown siblings. */
  async function step(id: string, direction: -1 | 1): Promise<void> {
    const rank = siblingRank(notebooks.all, id)
    const allowed = canStepInTree(shown(), id, direction) && planSiblingStep(notebooks.all, id, direction)
    if (!rank || !allowed) return
    if (pending) forget(pending)
    const move: PendingMove = { id, rank: rank.position, settled: false }
    pending = move
    const done = await notebooks.moveStep(id, direction)
    move.settled = true
    if (!done) return forget(move)
    timer = setTimeout(() => forget(move), pendingMoveTimeout)
  }

  return { announcement, step }
}
