import { onBeforeUnmount, watch, type ShallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Command, EditorView } from '@codemirror/view'
import { editorCommands } from '@/editor/editor_commands'
import { useEditorStore } from '@/stores/editor'

export interface PaletteEditorOptions {
  /** The editor on screen. */
  view: Readonly<ShallowRef<EditorView | null>>
  readOnly: () => boolean
  /** Whether the AI assistant is on for this account. */
  assistant: () => boolean
  /** Runs a command, then gives the focus back to the editor. */
  run: (command: Command) => void
}

/**
 * Offers the editor's commands to the command palette (issue #32) while an
 * editable note is in the editor: the palette is outside of it and only
 * knows what the editor store holds.
 */
export function usePaletteEditorCommands(options: PaletteEditorOptions): void {
  const { locale } = useI18n()
  const store = useEditorStore()

  const target = {
    /** The assistant works on a selected passage only (SPEC §8.7). */
    canRun: (id: string) =>
      id !== 'assistant.edit' ||
      (options.assistant() && options.view.value?.state.selection.main.empty === false),
    run: (id: string) => {
      const command = editorCommands.find((candidate) => candidate.id === id)
      if (command) options.run(command.command(() => locale.value))
    },
  }

  watch(
    () => options.view.value !== null && !options.readOnly(),
    (editable) => (editable ? store.setCommandTarget(target) : store.clearCommandTarget(target)),
    { immediate: true }
  )
  onBeforeUnmount(() => store.clearCommandTarget(target))
}
