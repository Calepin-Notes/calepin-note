import { computed, inject, ref, type ComputedRef, type InjectionKey, type Ref } from 'vue'
import { rovingTabStop } from '@/helpers/roving_focus'
import { readTreeRows, treeKeyAction, type TreeKeyAction, type TreeRow } from '@/helpers/tree_navigation'
import { useTypeAhead } from './useTypeAhead'

/**
 * Keyboard of a tree view (WAI-ARIA tree pattern) with a roving tabindex:
 * the tree is one tab stop, the arrows move between the visible rows
 * (`[role="treeitem"]` carrying `data-tree-id` and `data-tree-name`),
 * typing a name jumps to it, and the row actions are left to the caller. Rows read their tab stop through `useTreeItemFocus`.
 */
export interface TreeKeyboardOptions {
  /** Ids of the visible rows, in order. */
  visibleIds: Ref<readonly string[]>
  /** Row of the current selection: the tab stop until another one is focused. */
  activeId: Ref<string | null>
  select: (id: string) => void
  /** Expands (`true`) or collapses (`false`) a row. */
  setExpanded: (id: string, expanded: boolean) => void
  move: (id: string, direction: -1 | 1) => void
}

export interface TreeItemFocus {
  /** Row that holds the tree's tab stop. */
  tabbableId: ComputedRef<string | null>
}

export const treeItemFocusKey: InjectionKey<TreeItemFocus> = Symbol('treeItemFocus')

const rowSelector = '[role="treeitem"]'

export function useTreeKeyboard(root: Ref<HTMLElement | null>, options: TreeKeyboardOptions) {
  const focusedId = ref<string | null>(null)

  const typeAhead = useTypeAhead()

  const tabbableId = computed(() =>
    rovingTabStop(options.visibleIds.value, focusedId.value, options.activeId.value)
  )

  function rowElements(): HTMLElement[] {
    return [...(root.value?.querySelectorAll<HTMLElement>(rowSelector) ?? [])]
  }

  /** Focuses a row by id; returns whether it was found. */
  function focusRow(id: string): boolean {
    const row = rowElements().find((element) => element.dataset.treeId === id)
    if (!row) return false
    focusedId.value = id
    row.focus()
    return true
  }

  /** Opens the row's menu: its menu button, inside the row itself. */
  function openMenu(row: HTMLElement | undefined): void {
    const button = [...(row?.querySelectorAll<HTMLElement>('[aria-haspopup="menu"]') ?? [])].find(
      (element) => element.closest(rowSelector) === row
    )
    button?.click()
  }

  function run(action: TreeKeyAction, rows: HTMLElement[], index: number): void {
    if (action.kind === 'focus') return void focusRow(rows[action.index]?.dataset.treeId ?? '')
    if (action.kind === 'move') return options.move(action.id, action.direction)
    if (action.kind === 'menu') return openMenu(rows[index])
    if (action.kind === 'select') return options.select(action.id)
    if (action.kind === 'expandAll') return action.ids.forEach((id) => options.setExpanded(id, true))
    options.setExpanded(action.id, action.kind === 'expand')
  }

  /** Keys on a row (not on the buttons inside it, which keep their own). */
  function onKeydown(event: KeyboardEvent): void {
    const rows = rowElements()
    const index = rows.findIndex((row) => row === event.target)
    if (index < 0) return
    const treeRows = readTreeRows(rows)
    const action = treeKeyAction(treeRows, index, event)
    if (!action) return onType(event, treeRows, index)
    event.preventDefault()
    run(action, rows, index)
  }

  /**
   * A letter that leads to a row is spent: the app's shortcuts on plain
   * letters (`g a`, on the window) do not see it. Any other goes on to them.
   */
  function onType(event: KeyboardEvent, treeRows: readonly TreeRow[], index: number): void {
    const names = treeRows.map(({ name }) => name)
    const target = treeRows[typeAhead(event, names, index) ?? -1]
    if (!target) return
    event.preventDefault()
    event.stopPropagation()
    focusRow(target.id)
  }

  /** A row focused by a click or a tab keeps the tab stop. */
  function onFocusin(event: FocusEvent): void {
    const row = event.target instanceof Element ? event.target.closest<HTMLElement>(rowSelector) : null
    if (row?.dataset.treeId) focusedId.value = row.dataset.treeId
  }

  return { tabbableId, focusRow, onKeydown, onFocusin }
}

/**
 * Whether a row holds the tab stop of its tree. Outside a keyboard tree
 * (a row shown alone), every row is reachable.
 */
export function useTreeItemFocus(id: () => string): ComputedRef<boolean> {
  const tree = inject(treeItemFocusKey, null)
  return computed(() => (tree ? tree.tabbableId.value === id() : true))
}
