/**
 * The plugin API of the desktop app, as a plugin author sees it.
 *
 * Copy this file next to your plugin folders (in `plugins/`) and type your
 * entry module with JSDoc:
 *
 *   // @ts-check
 *   /** @param {import('../calepin-plugin').PluginApi} api *\/
 *   export default function activate(api) { … }
 *
 * or import the types from TypeScript and build the plugin yourself. The
 * CodeMirror and markdown-it types come from your own dev dependencies
 * (`@codemirror/state` and `@codemirror/view` 6, `markdown-it` 15); an
 * editor extension must still be built with `api.codemirror`.
 *
 * Every id is lower-case letters, digits and dashes (64 at most). A label is
 * plain text, trimmed and cut to 80 characters. What `activate` hands over
 * is checked at once: an invalid registration throws, and the plugin shows
 * as failed. What a callback throws or rejects with later is logged and
 * announced in a notice; the app goes on.
 */
import type { Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import type * as autocomplete from '@codemirror/autocomplete'
import type * as commands from '@codemirror/commands'
import type * as language from '@codemirror/language'
import type * as state from '@codemirror/state'
import type * as view from '@codemirror/view'
import type { MarkdownIt } from 'markdown-it'

/** The icons a header button may use. */
export type PluginIcon =
  | 'puzzle'
  | 'star'
  | 'bookmark'
  | 'calendar'
  | 'clock'
  | 'link'
  | 'list'
  | 'sparkles'
  | 'wand'
  | 'hash'
  | 'file-text'
  | 'zap'

/** A frozen copy of a note: changing it changes nothing in the app. */
export interface PluginNote {
  readonly id: string
  readonly title: string
  /** The Markdown text, as it is being edited. */
  readonly body: string
  readonly notebookId: string
  readonly status: string
  readonly pinned: boolean
}

/** One entry of a palette source or a sidebar section. */
export interface PluginListItem {
  readonly id: string
  /** Plain text, 80 characters at most. */
  readonly label: string
}

export interface CommandInput {
  id: string
  label: string
  /**
   * Default shortcuts in the app's syntax: `mod+shift+k` (`mod` is Cmd on
   * macOS, Ctrl elsewhere), or a sequence `g k`. A key the app or a plugin
   * listed before already uses is dropped; a bare Enter or Tab is refused.
   * The user can change them in Settings › Shortcuts.
   */
  bindings?: readonly string[]
  run(): unknown
  /** Whether the command can run now; one that throws turns it off. */
  enabled?(): boolean
}

export interface PaletteSourceInput {
  id: string
  /** Shown next to each of its items. */
  name: string
  /** Read each time the palette opens; 200 items at most. */
  items(): readonly PluginListItem[]
  choose(itemId: string): unknown
}

export interface HeaderButtonInput {
  id: string
  /** The button's accessible name and tooltip. */
  label: string
  /** `puzzle` when left out. */
  icon?: PluginIcon
  run(note: PluginNote): unknown
}

export interface NoteActionInput {
  id: string
  label: string
  /** Called with the note once its draft is saved. */
  run(note: PluginNote): unknown
}

export interface SidebarSectionInput {
  id: string
  title: string
  /** Read each time the section is shown or unfolded; 200 items at most. */
  items(): readonly PluginListItem[]
  choose(itemId: string): unknown
}

/** Installs itself on the app's markdown-it parser, after the app's rules. */
export type PluginMarkdownRule = (md: MarkdownIt) => void

/** The app's own CodeMirror modules. */
export interface PluginCodeMirror {
  readonly autocomplete: typeof autocomplete
  readonly commands: typeof commands
  readonly language: typeof language
  readonly state: typeof state
  readonly view: typeof view
}

export interface PluginInfo {
  readonly id: string
  readonly name: string
  readonly version: string
}

export interface PluginApi {
  /** The manifest's id, name and version (`init.js` for the user's init.js). */
  readonly plugin: PluginInfo
  /** The app's language (`fr`, `en`…), for the plugin's own texts. */
  locale(): string
  readonly commands: {
    /** A command of the palette and the shortcuts, id `plugin.<plugin id>.<id>`. */
    register(command: CommandInput): void
  }
  readonly palette: {
    registerSource(source: PaletteSourceInput): void
  }
  readonly editor: {
    /** An extension of the note editor, built with `api.codemirror`. */
    registerExtension(extension: Extension): void
    /** The editor of the note open in this window, or `null`. */
    view(): EditorView | null
  }
  readonly markdown: {
    /**
     * Runs for the preview, the presentation and the HTML export, never for
     * the public page of a shared note. Its output is sanitized like a
     * note's HTML; a render where a rule throws is done again without the
     * plugins' rules. The outline, the palette's headings and the cut into
     * slides keep the app's own syntax.
     */
    registerRule(rule: PluginMarkdownRule): void
  }
  readonly ui: {
    /** A button of the open note's header. */
    addHeaderButton(button: HeaderButtonInput): void
    /** An entry of the note's actions menu. */
    addNoteAction(action: NoteActionInput): void
    /** A section of the sidebar. */
    addSidebarSection(section: SidebarSectionInput): void
    /** A short message (plain text, 200 characters at most), shown a few seconds. */
    notify(text: string): void
  }
  readonly codemirror: PluginCodeMirror
}

/** The default export of a plugin's entry module (it may be async). */
export type ActivatePlugin = (api: PluginApi) => void | Promise<void>
