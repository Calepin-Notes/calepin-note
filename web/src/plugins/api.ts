import * as autocomplete from '@codemirror/autocomplete'
import * as commands from '@codemirror/commands'
import * as language from '@codemirror/language'
import * as state from '@codemirror/state'
import * as view from '@codemirror/view'
import type { Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type { MarkdownIt } from 'markdown-it'
import {
  checkLabel,
  contribution,
  pluginCommand,
  pluginHeaderButton,
  pluginNoteAction,
  pluginPaletteSource,
  pluginSidebarSection,
  type Contribution,
  type PluginCommand,
  type PluginHeaderButton,
  type PluginNoteAction,
  type PluginOwner,
  type PluginPaletteSource,
  type PluginSidebarSection,
} from '@/helpers/plugin_contributions'

/**
 * The API a local plugin of the desktop app gets (SPEC §8.10, issues #210
 * and #211): its entry module's default export is called once at startup
 * with it, `export default function activate(api) { … }` (it may be async).
 * The user's init.js gets the same, as plugin `init.js`. What a plugin adds
 * is checked and copied (`plugin_contributions.ts`); what the app calls
 * back later is guarded by the host: a plugin's error never stops the app.
 */

export type {
  PluginCommand,
  PluginHeaderButton,
  PluginIcon,
  PluginListItem,
  PluginNote,
  PluginNoteAction,
  PluginPaletteSource,
  PluginSidebarSection,
} from '@/helpers/plugin_contributions'

export interface PluginInfo {
  readonly id: string
  readonly name: string
  readonly version: string
}

/** A Markdown rule: installs itself on the app's markdown-it parser. */
export type PluginMarkdownRule = (md: MarkdownIt) => void

/** The app's own CodeMirror modules: a plugin's extensions are built with them. */
export interface PluginCodeMirror {
  readonly autocomplete: typeof autocomplete
  readonly commands: typeof commands
  readonly language: typeof language
  readonly state: typeof state
  readonly view: typeof view
}

export interface PluginApi {
  readonly plugin: PluginInfo
  /** The app's language, for the plugin to pick its own texts. */
  locale(): string
  readonly commands: {
    /** A command of the palette and the shortcuts, id `plugin.<plugin id>.<id>`. */
    register(command: unknown): void
  }
  readonly palette: { registerSource(source: unknown): void }
  readonly editor: {
    /** An extension of the note editor, built with `api.codemirror`. */
    registerExtension(extension: Extension): void
    /** The editor of the note open in this window, or `null`. */
    view(): EditorView | null
  }
  readonly markdown: {
    /** Runs on the parser of the previews; what it outputs is sanitized like a note's HTML. */
    registerRule(rule: PluginMarkdownRule): void
  }
  readonly ui: {
    addHeaderButton(button: unknown): void
    addNoteAction(action: unknown): void
    addSidebarSection(section: unknown): void
    /** A short message, shown a few seconds (plain text). */
    notify(text: string): void
  }
  readonly codemirror: PluginCodeMirror
}

/** What plugins add, by kind. */
export interface ContributionKinds {
  commands: PluginCommand
  paletteSources: PluginPaletteSource
  headerButtons: PluginHeaderButton
  noteActions: PluginNoteAction
  sidebarSections: PluginSidebarSection
}
export type ContributionKind = keyof ContributionKinds

/** Where the API puts what plugins add (the plugin registry store in the app). */
export interface PluginHost {
  locale(): string
  add<K extends ContributionKind>(kind: K, item: Contribution<ContributionKinds[K]>): void
  addEditorExtension(owner: PluginOwner, extension: Extension): void
  addMarkdownRule(owner: PluginOwner, rule: PluginMarkdownRule): void
  notify(owner: PluginOwner, text: string): void
  editorView(): EditorView | null
}

/** What a plugin's entry module exports. */
export interface PluginModule {
  default?: unknown
}

export const pluginCodeMirror: PluginCodeMirror = Object.freeze({
  autocomplete,
  commands,
  language,
  state,
  view,
})

/**
 * Refuses an extension the editor could not take (built with another copy
 * of CodeMirror, not an extension at all): the plugin learns it at once.
 */
export function checkExtension(extension: unknown): Extension {
  try {
    state.EditorState.create({ extensions: [extension as Extension] })
    return extension as Extension
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    throw new TypeError(`not an editor extension (build it with api.codemirror): ${reason}`)
  }
}

export function checkMarkdownRule(rule: unknown): PluginMarkdownRule {
  if (typeof rule !== 'function') throw new TypeError('a Markdown rule must be a function')
  return rule as PluginMarkdownRule
}

/** The API handed to one plugin. */
export function createPluginApi(info: PluginInfo, host: PluginHost): PluginApi {
  const plugin = Object.freeze({ id: info.id, name: info.name, version: info.version })
  const owner: PluginOwner = Object.freeze({ id: plugin.id, name: plugin.name })
  return Object.freeze({
    plugin,
    locale: () => host.locale(),
    commands: Object.freeze({
      register: (command: unknown) => host.add('commands', contribution(owner, pluginCommand(command))),
    }),
    palette: Object.freeze({
      registerSource: (source: unknown) =>
        host.add('paletteSources', contribution(owner, pluginPaletteSource(source))),
    }),
    editor: Object.freeze({
      registerExtension: (extension: Extension) => host.addEditorExtension(owner, checkExtension(extension)),
      view: () => host.editorView(),
    }),
    markdown: Object.freeze({
      registerRule: (rule: PluginMarkdownRule) => host.addMarkdownRule(owner, checkMarkdownRule(rule)),
    }),
    ui: Object.freeze({
      addHeaderButton: (button: unknown) =>
        host.add('headerButtons', contribution(owner, pluginHeaderButton(button))),
      addNoteAction: (action: unknown) =>
        host.add('noteActions', contribution(owner, pluginNoteAction(action))),
      addSidebarSection: (section: unknown) =>
        host.add('sidebarSections', contribution(owner, pluginSidebarSection(section))),
      notify: (text: string) => host.notify(owner, checkLabel(text, 'notice')),
    }),
    codemirror: pluginCodeMirror,
  })
}

/** Whether an imported module is an object a default export can be read from. */
export function isPluginModule(value: unknown): value is PluginModule {
  return typeof value === 'object' && value !== null
}

/** The identity init.js runs under: its id has a dot, which no plugin id has. */
export const initPluginInfo: PluginInfo = Object.freeze({ id: 'init.js', name: 'init.js', version: '' })
