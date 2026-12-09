import type { LocationQuery, LocationQueryRaw } from 'vue-router'

/**
 * Phone layout (SPEC §8.1): one column at a time, stacked like pages. The
 * step shown lives in the URL (`?pane=list`, `?pane=editor`), so each step
 * is a history entry and the system back gesture goes down the stack.
 */
export const stackPanes = ['sidebar', 'list', 'editor'] as const
export type StackPane = (typeof stackPanes)[number]

const paneParam = 'pane'

/** Step named by the URL; the sidebar, root of the stack, when none or unknown. */
export function paneFromQuery(query: LocationQuery): StackPane {
  const value = query[paneParam]
  return stackPanes.find((pane) => pane !== 'sidebar' && pane === value) ?? 'sidebar'
}

/** The URL query of a step, keeping the other parameters. */
export function queryForPane(query: LocationQuery, pane: StackPane): LocationQueryRaw {
  const rest = Object.fromEntries(Object.entries(query).filter(([key]) => key !== paneParam))
  return pane === 'sidebar' ? rest : { ...rest, [paneParam]: pane }
}

/** The step below another one (the sidebar is the root: it has none below). */
export function parentPane(pane: StackPane): StackPane {
  return stackPanes[Math.max(stackPanes.indexOf(pane) - 1, 0)] ?? 'sidebar'
}

/**
 * Step actually shown: the editor without an open note (after a reload, or
 * once the note is gone) shows the list rather than an empty page.
 */
export function shownPane(requested: StackPane, hasOpenNote: boolean): StackPane {
  return requested === 'editor' && !hasOpenNote ? 'list' : requested
}
