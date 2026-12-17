import type { Note } from '@calepin/shared'
import type { AppCommand } from '@/commands/types'
import { normalizeBinding } from './key_bindings'
import { bindingProblem } from './shortcuts'

/**
 * What a local plugin (or the user's init.js) adds to the app through its
 * API (SPEC §8.10, issue #211), checked and copied when it registers it: a
 * plugin's objects never reach the app as they are, so it cannot change
 * them later nor hand over something the app cannot draw.
 */

/** Who added a contribution: the plugin's identity. */
export interface PluginOwner {
  readonly id: string
  readonly name: string
}

/** One entry a palette source or a sidebar section lists. */
export interface PluginListItem {
  readonly id: string
  readonly label: string
}

/** A frozen copy of a note handed to a plugin: never an object of the stores. */
export interface PluginNote {
  readonly id: string
  readonly title: string
  readonly body: string
  readonly notebookId: string
  readonly status: string
  readonly pinned: boolean
}

export interface PluginCommand {
  readonly id: string
  /** Plain text, shown as it is. */
  readonly label: string
  /** Default bindings, the app's syntax (`mod+shift+k`, `g k`). */
  readonly bindings: readonly string[]
  run(): unknown
  enabled?(): boolean
}

export interface PluginPaletteSource {
  readonly id: string
  /** Shown next to each of its items. */
  readonly name: string
  /** Read each time the palette opens. */
  items(): readonly PluginListItem[]
  choose(itemId: string): unknown
}

/** Icons a plugin may pick by name (a fixed list: the whole set would weigh on the app). */
export const pluginIcons = [
  'puzzle',
  'star',
  'bookmark',
  'calendar',
  'clock',
  'link',
  'list',
  'sparkles',
  'wand',
  'hash',
  'file-text',
  'zap',
] as const
export type PluginIcon = (typeof pluginIcons)[number]

export interface PluginHeaderButton {
  readonly id: string
  readonly label: string
  readonly icon: PluginIcon
  run(note: PluginNote): unknown
}

export interface PluginNoteAction {
  readonly id: string
  readonly label: string
  run(note: PluginNote): unknown
}

export interface PluginSidebarSection {
  readonly id: string
  readonly title: string
  /** Read each time the section is shown. */
  items(): readonly PluginListItem[]
  choose(itemId: string): unknown
}

/** A contribution as the app keeps it: its owner and a key unique across plugins. */
export interface Contribution<T> {
  readonly owner: PluginOwner
  /** `<plugin id>.<contribution id>`. */
  readonly key: string
  readonly value: T
}

export const pluginLabelMaxLength = 80
/** A notice says a little more than a label. */
export const pluginNoticeMaxLength = 200
export const pluginListMaxItems = 200

const idPattern = /^[a-z0-9][a-z0-9-]{0,63}$/

type Fields = Record<string, unknown>

function fields(value: unknown, what: string): Fields {
  if (typeof value !== 'object' || value === null) throw new TypeError(`${what} must be an object`)
  return value as Fields
}

export function checkId(value: unknown, what: string): string {
  if (typeof value === 'string' && idPattern.test(value)) return value
  throw new TypeError(`${what}.id must be lowercase letters, digits and dashes (64 at most)`)
}

/** A text trimmed and cut to `max` characters (a label by default); refused when empty. */
export function checkLabel(value: unknown, what: string, max = pluginLabelMaxLength): string {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === '') throw new TypeError(`${what} must be a non-empty string`)
  return text.slice(0, max)
}

function checkFunction<T extends (...args: never[]) => unknown>(value: unknown, what: string): T {
  if (typeof value !== 'function') throw new TypeError(`${what} must be a function`)
  return value as T
}

/**
 * Bindings in canonical form; one the app cannot read, or would not let the
 * user choose for an app-wide command (a bare Enter, Tab…), is refused.
 */
export function checkBindings(value: unknown, what: string): string[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new TypeError(`${what}.bindings must be an array of strings`)
  return value.map((binding) => {
    const normalized = typeof binding === 'string' ? normalizeBinding(binding) : null
    if (normalized === null) throw new TypeError(`${what}.bindings: "${String(binding)}" is not a shortcut`)
    if (bindingProblem(normalized, 'app') !== null)
      throw new TypeError(`${what}.bindings: "${normalized}" needs Ctrl/Cmd or another key`)
    return normalized
  })
}

export function pluginCommand(value: unknown): PluginCommand {
  const input = fields(value, 'command')
  const enabled =
    input.enabled === undefined ? undefined : checkFunction<() => boolean>(input.enabled, 'command.enabled')
  return Object.freeze({
    id: checkId(input.id, 'command'),
    label: checkLabel(input.label, 'command.label'),
    bindings: Object.freeze(checkBindings(input.bindings, 'command')),
    run: checkFunction<() => unknown>(input.run, 'command.run'),
    ...(enabled ? { enabled } : {}),
  })
}

export function pluginPaletteSource(value: unknown): PluginPaletteSource {
  const input = fields(value, 'palette source')
  return Object.freeze({
    id: checkId(input.id, 'palette source'),
    name: checkLabel(input.name, 'palette source.name'),
    items: checkFunction<() => readonly PluginListItem[]>(input.items, 'palette source.items'),
    choose: checkFunction<(itemId: string) => unknown>(input.choose, 'palette source.choose'),
  })
}

export function isPluginIcon(value: unknown): value is PluginIcon {
  return pluginIcons.some((icon) => icon === value)
}

export function pluginHeaderButton(value: unknown): PluginHeaderButton {
  const input = fields(value, 'header button')
  if (input.icon !== undefined && !isPluginIcon(input.icon)) {
    throw new TypeError(`header button.icon must be one of ${pluginIcons.join(', ')}`)
  }
  return Object.freeze({
    id: checkId(input.id, 'header button'),
    label: checkLabel(input.label, 'header button.label'),
    icon: isPluginIcon(input.icon) ? input.icon : 'puzzle',
    run: checkFunction<(note: PluginNote) => unknown>(input.run, 'header button.run'),
  })
}

export function pluginNoteAction(value: unknown): PluginNoteAction {
  const input = fields(value, 'note action')
  return Object.freeze({
    id: checkId(input.id, 'note action'),
    label: checkLabel(input.label, 'note action.label'),
    run: checkFunction<(note: PluginNote) => unknown>(input.run, 'note action.run'),
  })
}

export function pluginSidebarSection(value: unknown): PluginSidebarSection {
  const input = fields(value, 'sidebar section')
  return Object.freeze({
    id: checkId(input.id, 'sidebar section'),
    title: checkLabel(input.title, 'sidebar section.title'),
    items: checkFunction<() => readonly PluginListItem[]>(input.items, 'sidebar section.items'),
    choose: checkFunction<(itemId: string) => unknown>(input.choose, 'sidebar section.choose'),
  })
}

function listItem(value: unknown): PluginListItem[] {
  if (typeof value !== 'object' || value === null) return []
  const { id, label } = value as Fields
  const text = typeof label === 'string' ? label.trim().slice(0, pluginLabelMaxLength) : ''
  return typeof id === 'string' && id !== '' && text !== '' ? [Object.freeze({ id, label: text })] : []
}

/**
 * The entries a plugin listed, those the app can show (an id and a label),
 * the first `pluginListMaxItems` of them; anything else gives none.
 */
export function pluginListItems(value: unknown): PluginListItem[] {
  if (!Array.isArray(value)) return []
  const items = value.flatMap(listItem)
  // The id keys the entry on screen: only its first entry is kept.
  const unique = items.filter((item, index) => items.findIndex((other) => other.id === item.id) === index)
  return unique.slice(0, pluginListMaxItems)
}

/** The contribution `value` of `owner`, keyed by both ids. */
export function contribution<T extends { id: string }>(owner: PluginOwner, value: T): Contribution<T> {
  return Object.freeze({ owner, key: `${owner.id}.${value.id}`, value })
}

/** `list` with `item` added, or in place of the one with its key (registered again). */
export function upsertContribution<T>(
  list: readonly Contribution<T>[],
  item: Contribution<T>
): Contribution<T>[] {
  const index = list.findIndex((current) => current.key === item.key)
  if (index === -1) return [...list, item]
  return list.map((current, position) => (position === index ? item : current))
}

/** The copy of a note a plugin gets; `body` is the text being edited when there is one. */
export function pluginNote(note: Note, body = note.body): PluginNote {
  return Object.freeze({
    id: note.id,
    title: note.title,
    body,
    notebookId: note.notebook_id,
    status: note.status,
    pinned: note.pinned,
  })
}

/** Runs a plugin's callback for the app: what it throws is reported, never thrown. */
export type PluginCall = <T>(owner: PluginOwner, run: () => T) => T | undefined

/** Prefix of the app command ids of plugin commands. */
export const pluginCommandPrefix = 'plugin.'

export function isPluginCommandId(id: string): boolean {
  return id.startsWith(pluginCommandPrefix)
}

/** A plugin command as an app command: its own label, guarded callbacks. */
export function pluginAppCommand(item: Contribution<PluginCommand>, call: PluginCall): AppCommand {
  const { owner, value } = item
  const enabled = value.enabled
  return {
    id: `${pluginCommandPrefix}${item.key}`,
    label: '',
    text: value.label,
    context: 'app',
    bindings: value.bindings,
    run: () => call(owner, () => value.run()),
    ...(enabled ? { enabled: guardedEnabled(owner, enabled, call) } : {}),
  }
}

/**
 * A plugin's `enabled`, asked at each key press and each opening of the
 * palette: one that throws is reported once, then the command stays off
 * (never a notice at every key).
 */
export function guardedEnabled(owner: PluginOwner, enabled: () => boolean, call: PluginCall): () => boolean {
  let failed = false
  return () => {
    if (failed) return false
    const answer = call(owner, () => {
      try {
        return enabled()
      } catch (error) {
        failed = true
        throw error
      }
    })
    return answer === true
  }
}
