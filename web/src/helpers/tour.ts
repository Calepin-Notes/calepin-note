import type { StackPane } from './phone_stack'

/**
 * The short tour of the app (SPEC §8.9): one popover per control, in
 * order. A control carries `data-tour="<anchor>"`. The AI agents step
 * points to the Settings link, where an agent is connected: the activity
 * panel of the sidebar only shows once an agent has worked.
 */
export const tourStepIds = [
  'newNote',
  'newNotebook',
  'search',
  'statuses',
  'tags',
  'sync',
  'agents',
  'settings',
] as const
export type TourStepId = (typeof tourStepIds)[number]

export const tourAnchors = [
  'new-note',
  'new-notebook',
  'search',
  'statuses',
  'tags',
  'sync',
  'settings',
] as const
export type TourAnchor = (typeof tourAnchors)[number]

export type TourLayout = 'wide' | 'phone'

export interface TourStep {
  id: TourStepId
  anchor: TourAnchor
  /** Step of the phone stack that shows the control. */
  pane: StackPane
}

const steps: Record<TourStepId, TourStep> = {
  newNote: { id: 'newNote', anchor: 'new-note', pane: 'list' },
  newNotebook: { id: 'newNotebook', anchor: 'new-notebook', pane: 'sidebar' },
  search: { id: 'search', anchor: 'search', pane: 'list' },
  statuses: { id: 'statuses', anchor: 'statuses', pane: 'sidebar' },
  tags: { id: 'tags', anchor: 'tags', pane: 'sidebar' },
  sync: { id: 'sync', anchor: 'sync', pane: 'sidebar' },
  agents: { id: 'agents', anchor: 'settings', pane: 'sidebar' },
  settings: { id: 'settings', anchor: 'settings', pane: 'sidebar' },
}

/**
 * Phone: one column at a time, so a shorter list grouped by column, the
 * sidebar first and then the note list.
 */
const phoneStepIds: readonly TourStepId[] = ['newNotebook', 'tags', 'agents', 'newNote', 'search']

/** The steps of a layout, in order. */
export function tourSteps(layout: TourLayout): TourStep[] {
  return (layout === 'phone' ? phoneStepIds : tourStepIds).map((id) => steps[id])
}

/** Index after a move of `delta` steps, kept inside a tour of `count` steps. */
export function moveTourStep(index: number, delta: number, count: number): number {
  return Math.min(Math.max(index + delta, 0), Math.max(count - 1, 0))
}

/**
 * The control of an anchor: the one on screen when several carry it (the
 * sync indicator sits in the header or in the sidebar), `null` when none.
 */
export function findTourAnchor(root: ParentNode, anchor: TourAnchor): HTMLElement | null {
  const found = [...root.querySelectorAll<HTMLElement>(`[data-tour="${anchor}"]`)]
  const onScreen = found.find((element) => {
    const { width, height } = element.getBoundingClientRect()
    return width > 0 && height > 0
  })
  return onScreen ?? found[0] ?? null
}
