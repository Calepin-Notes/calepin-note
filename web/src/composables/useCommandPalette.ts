import { computed, nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AppCommand } from '@/commands/types'
import { notebookPathLabels } from '@/helpers/notebook_tree'
import type { PaletteItem } from '@/helpers/palette'
import { noteTasks } from '@/helpers/task_toggle'
import { noteHeadings } from '@/markdown/headings'
import { useEditorStore } from '@/stores/editor'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { usePaletteStore } from '@/stores/palette'
import { useTagsStore } from '@/stores/tags'
import { useCommands } from './useCommands'

/**
 * Items of the command palette and what choosing one does (SPEC §8.5):
 * run a command, show a notebook or a tag, reveal a heading or a task of
 * the open note in the editor and the preview.
 */
export function useCommandPalette() {
  const { t } = useI18n()
  const palette = usePaletteStore()
  const navigation = useNavigationStore()
  const editor = useEditorStore()
  const notebooks = useNotebooksStore()
  const tags = useTagsStore()
  const { app, bound, isEnabled } = useCommands()
  const commandsById = new Map(app.map((command) => [command.id, command]))

  const commandItems = computed<PaletteItem[]>(() =>
    bound(app.filter((command) => command.inPalette !== false && isEnabled(command))).map((command) => ({
      key: `command:${command.id}`,
      kind: 'command',
      target: command.id,
      label: t(command.label),
      bindings: command.bindings,
    }))
  )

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

  const noteItems = computed<PaletteItem[]>(() => {
    const body = navigation.openNote?.trashed_at === null ? navigation.openNote.body : ''
    return [
      ...noteHeadings(body).map((heading) => ({
        key: `heading:${heading.line}`,
        kind: 'heading' as const,
        target: String(heading.line),
        label: heading.text,
        level: heading.level,
      })),
      ...noteTasks(body).map((task) => ({
        key: `task:${task.line}`,
        kind: 'task' as const,
        target: String(task.line),
        label: task.text,
        done: task.done,
      })),
    ]
  })

  const items = computed(() => [...commandItems.value, ...libraryItems.value, ...noteItems.value])

  function showNotebook(id: string): void {
    const outsideWorkspace = navigation.workspaceScope !== null && !navigation.workspaceScope.has(id)
    if (outsideWorkspace) navigation.leaveWorkspace()
    navigation.show({ kind: 'notebook', id })
  }

  const actions: Record<PaletteItem['kind'], (target: string) => unknown> = {
    command: (id) => (commandsById.get(id) as AppCommand | undefined)?.run(),
    notebook: showNotebook,
    tag: (id) => navigation.show({ kind: 'tag', id }),
    heading: (line) => editor.revealLine(Number(line)),
    task: (line) => editor.revealLine(Number(line)),
  }

  /**
   * Closes the palette, then acts once it is closed: a command may open a
   * dialog of its own, which then gives the focus back to where it was
   * before the palette, not to the palette's gone field.
   */
  async function choose(item: PaletteItem): Promise<void> {
    palette.close()
    await nextTick()
    await actions[item.kind](item.target)
  }

  return { items, choose }
}
