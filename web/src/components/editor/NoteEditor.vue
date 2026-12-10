<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Command } from '@codemirror/view'
import { fetchUrlTitle } from '@/api/url_title'
import type { EditorPreferences } from '@/helpers/editor_preferences'
import { useCodeMirror } from '@/composables/useCodeMirror'
import { useEditBar } from '@/composables/useEditBar'
import { useEditorKeymap } from '@/composables/useEditorKeymap'
import { useEditorLabels } from '@/composables/useEditorLabels'
import { useNoteLinkProvider } from '@/composables/useNoteLinkProvider'
import { useAttachmentsStore } from '@/stores/attachments'
import KeyboardEditBar from './KeyboardEditBar.vue'
import SelectionToolbar from './SelectionToolbar.vue'
import TableToolbar from './TableToolbar.vue'

/**
 * Markdown editor of the open note (SPEC §8.2): CodeMirror with the
 * floating selection toolbar and, in a table, the table toolbar. Touch
 * editing (a phone, or a touch screen with its on-screen keyboard out)
 * gets the edit bar above the keyboard instead (SPEC §8.1).
 */
interface Props {
  noteId: string
  body: string
  readOnly?: boolean
  preferences: EditorPreferences
}

const props = withDefaults(defineProps<Props>(), { readOnly: false })
const emit = defineEmits<{ change: [body: string]; scroll: [line: number]; cursor: [line: number] }>()
const { t } = useI18n()
const { editorLabels } = useEditorLabels()
const attachments = useAttachmentsStore()
const wrapper = ref<HTMLElement | null>(null)
const host = ref<HTMLElement | null>(null)

const options = computed(() => ({
  readOnly: props.readOnly,
  lineNumbers: props.preferences.lineNumbers,
  wrap: props.preferences.wrap,
  fetchUrlTitles: props.preferences.fetchUrlTitles,
}))

const editor = useCodeMirror(host, {
  noteId: toRef(props, 'noteId'),
  doc: toRef(props, 'body'),
  options,
  labels: editorLabels,
  ariaLabel: computed(() => t('editor.content')),
  keyBindings: useEditorKeymap(),
  links: useNoteLinkProvider(),
  insertImages: (files) => attachments.addImages(props.noteId, files),
  fetchUrlTitle,
  onChange: (body) => emit('change', body),
})

watch(editor.cursorLine, (line) => emit('cursor', line))

/**
 * Focus in the editor or in one of its toolbars: the toolbars stay while
 * the keyboard is in them (DOM focus state, hence kept here).
 */
const focusWithin = ref(false)
const editBar = useEditBar()
const selectionToolbar = ref<InstanceType<typeof SelectionToolbar> | null>(null)
const tableToolbar = ref<InstanceType<typeof TableToolbar> | null>(null)

function onFocusOut(event: FocusEvent): void {
  focusWithin.value = Boolean(wrapper.value?.contains(event.relatedTarget as Node | null))
}

/** Floating toolbar position, relative to the editor's box. */
const toolbarPosition = computed(() => {
  const box = wrapper.value?.getBoundingClientRect()
  const { empty, top, left } = editor.selection.value
  if (empty || !box || props.readOnly || !focusWithin.value || editBar.enabled.value) return null
  return { top: top - box.top - 4, left: Math.max(left - box.left, 0) }
})

const inTable = computed(() => Boolean(editor.table.value))
const showsTable = computed(
  () => inTable.value && !props.readOnly && focusWithin.value && !editBar.enabled.value
)
/** The edit bar shows while the editor has the focus, hence while the keyboard is out. */
const showsEditBar = computed(() => editBar.enabled.value && !props.readOnly && focusWithin.value)

function run(command: Command): void {
  editor.run(command)
}

/**
 * Alt+F10 moves into the toolbar on screen (selection first, then table),
 * unless the editor took the key for the format choice of a pasted address.
 */
function onKeydown(event: KeyboardEvent): void {
  if (!event.altKey || event.key !== 'F10' || event.defaultPrevented) return
  const toolbar = selectionToolbar.value ?? tableToolbar.value
  if (!toolbar) return
  event.preventDefault()
  toolbar.focusFirst()
}

defineExpose({ revealLines: editor.revealLines, topLine: editor.topLine })
</script>

<template>
  <div
    ref="wrapper"
    class="relative flex min-h-0 flex-1 flex-col gap-2"
    :class="`reading-${props.preferences.readingWidth}`"
    data-testid="note-editor"
    @focusin="focusWithin = true"
    @focusout="onFocusOut"
    @keydown="onKeydown"
  >
    <TableToolbar v-if="showsTable" ref="tableToolbar" @run="run" @escape="editor.focus" />
    <div
      ref="host"
      class="min-h-0 flex-1 overflow-hidden"
      :class="{ 'pb-14': showsEditBar && !inTable, 'pb-28': showsEditBar && inTable }"
      @scroll.capture="emit('scroll', editor.topLine())"
    ></div>
    <SelectionToolbar
      v-if="toolbarPosition"
      ref="selectionToolbar"
      :top="toolbarPosition.top"
      :left="toolbarPosition.left"
      @run="run"
      @escape="editor.focus"
    />
    <KeyboardEditBar v-if="showsEditBar" :bottom="editBar.bottom.value" :in-table="inTable" @run="run" />
  </div>
</template>
