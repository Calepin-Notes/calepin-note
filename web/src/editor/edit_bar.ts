import { indentLess, indentMore, redo, undo } from '@codemirror/commands'
import type { Command } from '@codemirror/view'
import { openSlashMenu } from './completions'
import { insertLink, toggleBold, toggleHighlight, toggleItalic } from './formatting'

/**
 * Buttons of the edit bar above a phone's keyboard (SPEC §8.1), in order.
 * They run the editor's own commands: those of the keyboard shortcuts, of
 * the selection toolbar, of Tab and Shift+Tab in lists, and the slash menu.
 */
export const editBarKeys = [
  'slash',
  'bold',
  'italic',
  'link',
  'highlight',
  'outdent',
  'indent',
  'undo',
  'redo',
] as const
export type EditBarKey = (typeof editBarKeys)[number]

export const editBarCommands: Record<EditBarKey, Command> = {
  slash: openSlashMenu,
  bold: toggleBold,
  italic: toggleItalic,
  link: insertLink,
  highlight: toggleHighlight,
  outdent: indentLess,
  indent: indentMore,
  undo,
  redo,
}
