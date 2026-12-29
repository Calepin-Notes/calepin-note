import { focusIsLost } from './focus'

/**
 * Skip link (WCAG 2.4.1): the first control of a page jumps over the
 * header and the navigation to the main content, which carries this id.
 */
export const mainContentId = 'main-content'

/**
 * Focuses the main content (the element with `mainContentId`, else the
 * page's `<main>`), made focusable from script if it is not. Returns
 * whether there was one.
 */
export function focusMainContent(root: ParentNode = document): boolean {
  const target =
    root.querySelector<HTMLElement>(`#${mainContentId}`) ?? root.querySelector<HTMLElement>('main')
  if (!target) return false
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
  target.focus()
  return true
}

/** After an action whose control left the page: the focus goes to the main content, not nowhere. */
export function focusMainIfLost(): void {
  if (focusIsLost(document)) focusMainContent()
}

/** Columns of the notes screen (the phone stack's steps). */
export type ShellColumn = 'sidebar' | 'list' | 'editor'

/**
 * Main content of the notes screen, its `<main>` and the target of the skip
 * link (issue #332): the note, or on a phone the step shown.
 */
export function mainContentColumn(phonePane: ShellColumn | null): ShellColumn {
  return phonePane ?? 'editor'
}
