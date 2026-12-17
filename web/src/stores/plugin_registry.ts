import { computed, ref, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import type { Extension } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { i18n } from '@/i18n'
import {
  pluginAppCommand,
  upsertContribution,
  type Contribution,
  type PluginOwner,
} from '@/helpers/plugin_contributions'
import type { OwnedMarkdownRule, PluginMarkdown } from '@/markdown/renderer'
import type { ContributionKind, ContributionKinds, PluginHost } from '@/plugins/api'

/** How long a plugin's notice stays (ms). */
export const pluginNoticeMs = 4000

/** A message of a plugin, or the news that one of its actions failed. */
export type PluginNotice =
  { kind: 'message'; plugin: string; text: string } | { kind: 'failed'; plugin: string }

export interface OwnedExtension {
  readonly owner: PluginOwner
  readonly extension: Extension
}

type ContributionLists = { [K in ContributionKind]: readonly Contribution<ContributionKinds[K]>[] }

const emptyLists = (): ContributionLists => ({
  commands: [],
  paletteSources: [],
  headerButtons: [],
  noteActions: [],
  sidebarSections: [],
})

/**
 * What the local plugins and init.js added to the app (SPEC §8.10, issue
 * #211), and the guard around every call back into them: what a plugin
 * throws is logged and announced, the app goes on. Contributions live in
 * shallow refs: plugin objects and CodeMirror extensions are never made
 * reactive (a proxied extension is no longer recognized by the editor).
 */
export const usePluginRegistryStore = defineStore('pluginRegistry', () => {
  const lists = shallowRef<ContributionLists>(emptyLists())
  const editorExtensions = shallowRef<readonly OwnedExtension[]>([])
  const markdownRules = shallowRef<readonly OwnedMarkdownRule[]>([])
  const editorView = shallowRef<EditorView | null>(null)
  const notice = ref<PluginNotice | null>(null)
  let timer: ReturnType<typeof setTimeout> | null = null

  /**
   * Shows a notice after the current task's code: a plugin may be called
   * while the palette or a list computes, which must not change state.
   */
  function show(next: PluginNotice): void {
    queueMicrotask(() => {
      notice.value = next
      if (timer !== null) clearTimeout(timer)
      timer = setTimeout(() => (notice.value = null), pluginNoticeMs)
    })
  }

  function report(owner: PluginOwner, error: unknown): void {
    // eslint-disable-next-line no-console -- a plugin's own code: its error, with its stack, belongs in the console
    console.error(`plugin ${owner.id} failed`, error)
    show({ kind: 'failed', plugin: owner.name })
  }

  /**
   * Runs a plugin's callback: what it throws, or a promise it returns
   * rejects with, is reported, never thrown (the promise then resolves to
   * `undefined`).
   */
  function call<T>(owner: PluginOwner, run: () => T): T | undefined {
    try {
      const result = run()
      if (!(result instanceof Promise)) return result
      return result.catch((error: unknown) => report(owner, error)) as T
    } catch (error) {
      report(owner, error)
      return undefined
    }
  }

  const host: PluginHost = {
    locale: () => i18n.global.locale.value,
    add(kind, item) {
      lists.value = { ...lists.value, [kind]: upsertContribution(lists.value[kind], item) }
    },
    addEditorExtension(owner, extension) {
      editorExtensions.value = [...editorExtensions.value, { owner, extension }]
    },
    addMarkdownRule(owner, rule) {
      markdownRules.value = [...markdownRules.value, { owner, rule }]
    },
    notify: (owner, text) => show({ kind: 'message', plugin: owner.name, text }),
    editorView: () => editorView.value,
  }

  const commands = computed(() => lists.value.commands.map((item) => pluginAppCommand(item, call)))
  const paletteSources = computed(() => lists.value.paletteSources)
  const headerButtons = computed(() => lists.value.headerButtons)
  const noteActions = computed(() => lists.value.noteActions)
  const sidebarSections = computed(() => lists.value.sidebarSections)
  const extensions = computed(() => editorExtensions.value.map((item) => item.extension))
  /** What the local renders take (`null` without rules): the list's identity keys the parser. */
  const markdown = computed<PluginMarkdown | null>(() =>
    markdownRules.value.length === 0 ? null : { rules: markdownRules.value, report }
  )

  function setEditorView(next: EditorView | null): void {
    editorView.value = next
  }

  return {
    host,
    call,
    report,
    commands,
    paletteSources,
    headerButtons,
    noteActions,
    sidebarSections,
    extensions,
    markdown,
    notice,
    editorView,
    setEditorView,
  }
})
