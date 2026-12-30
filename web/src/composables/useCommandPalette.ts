import { computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AppCommand, CommandInfo } from '@/commands/types'
import { editorCommands } from '@/editor/editor_commands'
import { commandLabel } from '@/helpers/command_label'
import { notebookPathLabels } from '@/helpers/notebook_tree'
import { pluginPaletteItems, type PaletteItem } from '@/helpers/palette'
import { pluginListItems } from '@/helpers/plugin_contributions'
import { noteTasks } from '@/helpers/task_toggle'
import { noteHeadings } from '@/markdown/headings'
import { useEditorStore } from '@/stores/editor'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { usePaletteStore } from '@/stores/palette'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { useTagsStore } from '@/stores/tags'
import { useCommands } from './useCommands'

/**
 * Items of the command palette and what choosing one does (SPEC §8.5):
 * run a command (the editor's own while a note is edited), show a notebook or a tag, reveal a heading or a task of
 * the open note in the editor and the preview, or hand a plugin's item
 * back to its source.
 */
export function useCommandPalette() {
  const { t } = useI18n()
  const palette = usePaletteStore()
  const navigation = useNavigationStore()
  const editor = useEditorStore()
  const notebooks = useNotebooksStore()
  const tags = useTagsStore()
  const plugins = usePluginRegistryStore()
  const { app, bound, isEnabled } = useCommands()
  const commandsById = computed(() => new Map(app.value.map((command) => [command.id, command])))

  /**
   * The editor's commands it can run now, while an editable note is in it.
   * Read again each time the palette opens: a selection is not reactive.
   */
  const runnableEditorCommands = computed(() => {
    const target = palette.open ? editor.commandTarget : null
    return target ? editorCommands.filter(({ id }) => target.canRun(id)) : []
  })

  const commandItems = computed<PaletteItem[]>(() => {
    const appWide = app.value.filter((command) => command.inPalette !== false && isEnabled(command))
    return bound<CommandInfo>([...appWide, ...runnableEditorCommands.value]).map((command) => ({
      key: `command:${command.id}`,
      kind: 'command',
      target: command.id,
      label: commandLabel(command, t),
      bindings: command.bindings,
    }))
  })

  const libraryItems = computed<PaletteItem[]>(() => {
    const paths = notebookPathLabels(notebooks.all)
    return [
      ...notebooks.all.map((notebook) => ({
        key: `notebook:${notebook.id}`,
        kind: 'notebook' as const,
        target: notebook.id,
        label: paths.get(notebook.id) ?? notebook.name,
      })),
      ...tags.all
        .filter((tag) => tag.deleted_at === null)
        .map((tag) => ({ key: `tag:${tag.id}`, kind: 'tag' as const, target: tag.id, label: tag.name })),
    ]
  })

  /** Headings and tasks of the open note, once it is read (never the previous note's). */
  const noteItems = computed<PaletteItem[]>(() => {
    const note = navigation.currentNote
    if (!note || note.trashed_at !== null) return []
    return [
      ...noteHeadings(note.body).map((heading) => ({
        key: `heading:${heading.line}`,
        kind: 'heading' as const,
        target: String(heading.line),
        noteId: note.id,
        label: heading.text,
        level: heading.level,
      })),
      ...noteTasks(note.body).map((task) => ({
        key: `task:${task.line}`,
        kind: 'task' as const,
        target: String(task.line),
        noteId: note.id,
        label: task.text,
        done: task.done,
      })),
    ]
  })

  /**
   * Items of the plugins' sources (desktop app, #211), read again each time
   * the palette opens: a plugin's data is not reactive. A source that throws
   * lists nothing.
   */
  const pluginItems = computed<PaletteItem[]>(() => {
    if (!palette.open) return []
    return plugins.paletteSources.flatMap((source) =>
      pluginPaletteItems(source, pluginListItems(plugins.call(source.owner, () => source.value.items())))
    )
  })

  const items = computed(() => [
    ...commandItems.value,
    ...libraryItems.value,
    ...noteItems.value,
    ...pluginItems.value,
  ])

  /** An app command, or one the editor runs on its text. */
  function runCommand({ target }: PaletteItem): unknown {
    const command: AppCommand | undefined = commandsById.value.get(target)
    return command ? command.run() : editor.commandTarget?.run(target)
  }

  function choosePluginItem({ source, target }: PaletteItem): unknown {
    const found = plugins.paletteSources.find((candidate) => candidate.key === source?.key)
    return found ? plugins.call(found.owner, () => found.value.choose(target)) : undefined
  }

  function showNotebook(id: string): void {
    const outsideWorkspace = navigation.workspaceScope !== null && !navigation.workspaceScope.has(id)
    if (outsideWorkspace) navigation.leaveWorkspace()
    navigation.show({ kind: 'notebook', id })
  }

  /** A heading or a task: its line, in the note it was listed from. */
  function revealItem(item: PaletteItem): void {
    if (item.noteId) editor.revealLine(item.noteId, Number(item.target))
  }

  const actions: Record<PaletteItem['kind'], (item: PaletteItem) => unknown> = {
    command: runCommand,
    notebook: ({ target }) => showNotebook(target),
    tag: ({ target }) => navigation.show({ kind: 'tag', id: target }),
    heading: revealItem,
    task: revealItem,
    plugin: choosePluginItem,
  }

  /**
   * Closes the palette, then acts once it is closed: a command may open a
   * dialog of its own, which then gives the focus back to where it was
   * before the palette, not to the palette's gone field.
   */
  async function choose(item: PaletteItem): Promise<void> {
    palette.close()
    await nextTick()
    await actions[item.kind](item)
  }

  return { items, choose }
}
