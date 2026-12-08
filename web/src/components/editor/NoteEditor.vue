<script setup lang="ts">
import { computed, ref, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { StateCommand } from '@codemirror/state'
import type { EditorPreferences } from '@/helpers/editor_preferences'
import { useCodeMirror } from '@/composables/useCodeMirror'
import { useEditorLabels } from '@/composables/useEditorLabels'
import { useNoteLinkProvider } from '@/composables/useNoteLinkProvider'
import SelectionToolbar from './SelectionToolbar.vue'
import TableToolbar from './TableToolbar.vue'

/**
 * Markdown editor of the open note (SPEC §8.2): CodeMirror with the
 * floating selection toolbar and, in a table, the table toolbar.
 */
interface Props {
  noteId: string
  body: string
  readOnly?: boolean
  preferences: EditorPreferences
}

const props = withDefaults(defineProps<Props>(), { readOnly: false })
const emit = defineEmits<{ change: [body: string]; scroll: [line: number] }>()
const { t, locale } = useI18n()
const { editorLabels } = useEditorLabels()
const wrapper = ref<HTMLElement | null>(null)
const host = ref<HTMLElement | null>(null)

const options = computed(() => ({
  readOnly: props.readOnly,
  lineNumbers: props.preferences.lineNumbers,
  wrap: props.preferences.wrap,
}))

const editor = useCodeMirror(host, {
  noteId: toRef(props, 'noteId'),
  doc: toRef(props, 'body'),
  options,
  labels: editorLabels,
  ariaLabel: computed(() => t('editor.content')),
  locale: () => locale.value,
  links: useNoteLinkProvider(),
  onChange: (body) => emit('change', body),
})

/** Floating toolbar position, relative to the editor's box. */
const toolbarPosition = computed(() => {
  const box = wrapper.value?.getBoundingClientRect()
  const { empty, top, left } = editor.selection.value
  if (empty || !box || props.readOnly || !editor.focused.value) return null
  return { top: top - box.top - 4, left: Math.max(left - box.left, 0) }
})

const showsTable = computed(() => Boolean(editor.table.value) && !props.readOnly && editor.focused.value)

function run(command: StateCommand): void {
  editor.run(command)
}

defineExpose({ revealLines: editor.revealLines, topLine: editor.topLine })
</script>

<template>
  <div
    ref="wrapper"
    class="relative flex min-h-0 flex-1 flex-col gap-2"
    :class="`reading-${props.preferences.readingWidth}`"
    data-testid="note-editor"
  >
    <TableToolbar v-if="showsTable" @run="run" />
    <div
      ref="host"
      class="min-h-0 flex-1 overflow-hidden"
      @scroll.capture="emit('scroll', editor.topLine())"
    ></div>
    <SelectionToolbar v-if="toolbarPosition" :top="toolbarPosition.top" :left="toolbarPosition.left" @run="run" />
  </div>
</template>
