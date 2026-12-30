<script setup lang="ts">
import { computed, onBeforeUnmount, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Command } from '@codemirror/view'
import { fetchUrlTitle } from '@/api/url_title'
import { isDesktop } from '@/api/server_url'
import { assistantErrorKey } from '@/helpers/assistant_errors'
import { promptPlacement } from '@/helpers/assistant_placement'
import type { EditorPreferences } from '@/helpers/editor_preferences'
import { useAssistant } from '@/composables/useAssistant'
import { useCodeMirror } from '@/composables/useCodeMirror'
import { useEditBar } from '@/composables/useEditBar'
import { useEditorKeymap } from '@/composables/useEditorKeymap'
import { useEditorLabels } from '@/composables/useEditorLabels'
import { useNoteLinkProvider } from '@/composables/useNoteLinkProvider'
import { usePaletteEditorCommands } from '@/composables/usePaletteEditorCommands'
import { useAssistantStore } from '@/stores/assistant'
import { useAssistantPromptsStore } from '@/stores/assistant_prompts'
import { useAttachmentsStore } from '@/stores/attachments'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import AssistantPrompt from './AssistantPrompt.vue'
import AssistantProposalBar from './AssistantProposalBar.vue'
import KeyboardEditBar from './KeyboardEditBar.vue'
import SelectionToolbar from './SelectionToolbar.vue'
import TableToolbar from './TableToolbar.vue'

/**
 * Markdown editor of the open note (SPEC §8.2): CodeMirror with the
 * floating selection toolbar and, in a table, the table toolbar. Touch
 * editing (a phone, or a touch screen with its on-screen keyboard out)
 * gets the edit bar above the keyboard instead (SPEC §8.1). With the AI
 * assistant on, both offer it for the selected passage (SPEC §8.7).
 */
interface Props {
  noteId: string
  /** Title of the note, sent to the AI assistant as context. */
  title?: string
  body: string
  readOnly?: boolean
  preferences: EditorPreferences
}

const props = withDefaults(defineProps<Props>(), { title: '', readOnly: false })
const emit = defineEmits<{ change: [body: string]; scroll: [line: number]; cursor: [line: number] }>()
const { t } = useI18n()
const { editorLabels } = useEditorLabels()
const attachments = useAttachmentsStore()
const assistantStore = useAssistantStore()
const assistantPrompts = useAssistantPromptsStore()
const plugins = usePluginRegistryStore()
const wrapper = ref<HTMLElement | null>(null)
const host = ref<HTMLElement | null>(null)

const options = computed(() => ({
  readOnly: props.readOnly,
  lineNumbers: props.preferences.lineNumbers,
  wrap: props.preferences.wrap,
  fetchUrlTitles: props.preferences.fetchUrlTitles,
  assistant: assistantStore.available,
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
  pluginExtensions: computed(() => plugins.extensions),
  onChange: (body) => emit('change', body),
})

// The plugins' `api.editor.view()` (desktop app, #211): this editor while it is on screen.
watch(editor.view, (view) => plugins.setEditorView(view), { immediate: true })
onBeforeUnmount(() => {
  if (plugins.editorView === editor.view.value) plugins.setEditorView(null)
})

usePaletteEditorCommands({
  view: editor.view,
  readOnly: () => props.readOnly,
  assistant: () => assistantStore.available,
  run: editor.run,
})

watch(editor.cursorLine, (line) => emit('cursor', line))

const assistant = useAssistant({ view: editor.view, session: editor.assistant, title: () => props.title })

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
  const hidden = props.readOnly || !focusWithin.value || editBar.enabled.value || editor.assistant.value
  if (empty || !box || hidden) return null
  return { top: top - box.top - 4, left: Math.max(left - box.left, 0) }
})

/** Counts the scrolls of the editor: what is placed next to the text is placed again. */
const scrolls = ref(0)

function onScroll(): void {
  scrolls.value += 1
  emit('scroll', editor.topLine())
}

// A failure is about the note it happened in.
watch(() => props.noteId, assistant.clearFailure)

/** Size kept free for the assistant's prompt panel (its `w-80 max-h-80`). */
const promptPanel = { width: 320, height: 320 }

/** Where the assistant's prompt goes: next to the passage it is about. */
const assistantPlacement = computed(() => {
  // Read so that the panel follows the passage while the editor scrolls.
  void scrolls.value
  const session = editor.assistant.value
  const view = editor.view.value
  const box = wrapper.value?.getBoundingClientRect()
  if (session?.phase !== 'prompt' || !view || !box) return null
  const start = view.coordsAtPos(session.from)
  const end = view.coordsAtPos(session.to)
  // A passage scrolled out of view has no coordinates: the prompt then sits at the top.
  return start && end ? promptPlacement({ box, start, end, panel: promptPanel }) : { left: 0, top: 0 }
})

/** The proposal's phase while one is being written or waits for an answer. */
const proposalPhase = computed(() => {
  const phase = editor.assistant.value?.phase
  return phase === 'loading' || phase === 'ready' ? phase : null
})

const failureText = computed(() => {
  const failure = assistant.failure.value
  if (!failure) return ''
  const message = t(`assistant.errors.${assistantErrorKey(failure.code, isDesktop())}`)
  return failure.detail ? t('assistant.errors.detail', { message, detail: failure.detail }) : message
})

const inTable = computed(() => Boolean(editor.table.value))
const showsTable = computed(
  () => inTable.value && !props.readOnly && focusWithin.value && !editBar.enabled.value
)
/** The edit bar shows while the editor has the focus, hence while the keyboard is out. */
const showsEditBar = computed(() => editBar.enabled.value && !props.readOnly && focusWithin.value)

/** Height of the edit bar, alone or with the table tools above it. */
const editBarHeights = { alone: 56, withTable: 112 }

/**
 * Room kept free under the text for the edit bar and, where it covers the
 * page instead of resizing it (iOS), the keyboard below the bar (issue #55).
 */
const editBarRoom = computed(() =>
  showsEditBar.value
    ? editBar.bottom.value + (inTable.value ? editBarHeights.withTable : editBarHeights.alone)
    : 0
)
// The keyboard comes out after the tap: the cursor's line is shown again above it.
watch(editBarRoom, (room) => room > 0 && editor.revealCursor(), { flush: 'post' })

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
      :style="{ paddingBottom: editBarRoom ? `${editBarRoom}px` : undefined }"
      @scroll.capture="onScroll"
    ></div>
    <SelectionToolbar
      v-if="toolbarPosition"
      ref="selectionToolbar"
      :top="toolbarPosition.top"
      :left="toolbarPosition.left"
      :assistant="assistantStore.available"
      @run="run"
      @escape="editor.focus"
    />
    <AssistantPrompt
      v-if="assistantPlacement"
      :placement="assistantPlacement"
      :prompts="assistantPrompts.all"
      @submit="assistant.submit"
      @cancel="assistant.dismiss"
    />
    <AssistantProposalBar
      v-if="proposalPhase"
      :phase="proposalPhase"
      :at-top="editBar.enabled.value"
      @accept="assistant.accept"
      @discard="assistant.dismiss"
    />
    <BaseAlert
      v-if="assistant.failure.value"
      tone="error"
      class="absolute inset-x-2 bottom-2 z-20"
      data-testid="assistant-error"
    >
      <p>{{ failureText }}</p>
      <BaseButton variant="secondary" class="mt-1" @click="assistant.clearFailure">
        {{ t('assistant.errors.dismiss') }}
      </BaseButton>
    </BaseAlert>
    <KeyboardEditBar
      v-if="showsEditBar"
      :bottom="editBar.bottom.value"
      :in-table="inTable"
      :assistant="assistantStore.available"
      :has-selection="!editor.selection.value.empty"
      @run="run"
    />
  </div>
</template>
