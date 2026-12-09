import { indentLess, indentMore, redo, undo } from '@codemirror/commands'
import type { Command } from '@codemirror/view'
import { openSlashMenu } from './completions'
import { formatCommands, formatKeys } from './format_actions'

/**
 * Buttons of the edit bar above a phone's keyboard (SPEC §8.1), in order.
 * They run the editor's own commands: the slash menu, every action of the
 * selection toolbar (which the bar replaces), Tab and Shift+Tab in lists,
 * undo and redo.
 */
export const editBarKeys = ['slash', ...formatKeys, 'outdent', 'indent', 'undo', 'redo'] as const
export type EditBarKey = (typeof editBarKeys)[number]

export const editBarCommands: Record<EditBarKey, Command> = {
  slash: openSlashMenu,
  ...formatCommands,
  outdent: indentLess,
  indent: indentMore,
  undo,
  redo,
}
