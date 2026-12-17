/**
 * Commands of the app (SPEC §8.5, §8.9): each one has a translated label,
 * a context deciding where its shortcuts fire, and default bindings the
 * user may change on this device.
 *
 * - `app`: anywhere on the notes screen, the editor included (a binding
 *   without Ctrl/Cmd is ignored while typing in a field);
 * - `list`: outside text fields (the note list, the preview…);
 * - `editor`: inside the Markdown editor, run by CodeMirror.
 */
export type ShortcutContext = 'app' | 'list' | 'editor'

export const shortcutContexts: readonly ShortcutContext[] = ['app', 'list', 'editor']

export interface CommandInfo {
  /** Stable identifier, the key of the user's custom bindings. */
  id: string
  /** i18n key of the label. */
  label: string
  /** Plain label, shown as it is instead of `label` (a plugin's command). */
  text?: string
  context: ShortcutContext
  /** Default bindings (`mod+shift+d`, `g a`); may be empty. */
  bindings: readonly string[]
}

/** A command of the `app` or `list` context, run outside the editor. */
export interface AppCommand extends CommandInfo {
  context: 'app' | 'list'
  run: () => unknown
  /** Whether it can run now (a note is open…); its keys are left alone otherwise. */
  enabled?: () => boolean
  /** Offered in the command palette (default: yes). */
  inPalette?: boolean
}
