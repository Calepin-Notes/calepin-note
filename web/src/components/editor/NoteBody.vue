<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Note } from '@calepin/shared'
import { noteHeadings } from '@/markdown/headings'
import type { NoteLink, NoteLinkTarget } from '@/helpers/note_links'
import { removeImageReferences } from '@/helpers/image_markdown'
import type { ListTarget } from '@/helpers/list_conversion'
import { toggleTaskLine } from '@/helpers/task_toggle'
import { convertListAt } from '@/markdown/lists'
import { useAttachmentsStore } from '@/stores/attachments'
import { useEditorStore } from '@/stores/editor'
import { useNoticesStore } from '@/stores/notices'
import { useSearchStore } from '@/stores/search'
import type NotePreview from '@/components/preview/NotePreview.vue'
import { LazyNoteEditor, LazyNotePreview } from '@/components/lazy'
import type NoteEditor from './NoteEditor.vue'

/**
 * Body of the open note in the chosen mode (SPEC §8.2): editor, preview,
 * or both side by side with the preview following the editor's scroll.
 * Reveals the line or heading a note link points to.
 */
interface Props {
  note: Note
  /** Title as typed (the draft's), sent to the AI assistant as context. */
  title?: string
  body: string
  readOnly: boolean
}

const props = withDefaults(defineProps<Props>(), { title: undefined })
const emit = defineEmits<{ change: [body: string] }>()
const editor = useEditorStore()
const search = useSearchStore()
const attachments = useAttachmentsStore()
const notices = useNoticesStore()
const { t } = useI18n()
const editorPane = ref<InstanceType<typeof NoteEditor> | null>(null)
const previewPane = ref<InstanceType<typeof NotePreview> | null>(null)

const showsEditor = computed(() => editor.mode !== 'preview')
const showsPreview = computed(() => editor.mode !== 'editor')

function onScroll(line: number): void {
  editor.activeLine = line
  if (editor.mode === 'split') previewPane.value?.scrollToLine(line)
}

/** The preview drives the outline only when it is shown alone (in split mode it follows the editor). */
function onPreviewScroll(line: number): void {
  if (editor.mode === 'preview') editor.activeLine = line
}

/** Shown alone, the preview tells where the reader is (it may keep the split view's scroll). */
watch(
  () => editor.mode,
  async (mode) => {
    if (mode !== 'preview') return
    await nextTick()
    editor.activeLine = previewPane.value?.topLine() ?? 1
  }
)

function onToggleTask(line: number): void {
  emit('change', toggleTaskLine(props.body, line))
}

const listNotice = 'list-converted'
/** Longer than a plain message: there is something to read and to do. */
const listNoticeMs = 8000

/** Converts the list on a line (1-based) of the preview; the notice undoes it until the note changes. */
function onConvertList(line: number, target: ListTarget): void {
  const { body: before } = props
  const after = convertListAt(before, line - 1, target)
  if (after === before) return
  emit('change', after)
  notices.show({
    key: listNotice,
    text: t('editor.preview.listMenu.converted'),
    action: {
      label: t('editor.preview.listMenu.undo'),
      run: () => {
        if (props.body === after && !props.readOnly) emit('change', before)
      },
    },
    duration: listNoticeMs,
  })
}

// Another note is open: there is nothing left to undo here.
watch(
  () => props.note.id,
  () => notices.dismiss(listNotice)
)
onBeforeUnmount(() => notices.dismiss(listNotice))

/** Deleting an image from the viewer removes the file and its references in the note. */
function onDeleteImage(id: string): void {
  emit('change', removeImageReferences(props.body, id))
  void attachments.remove(id)
}

function onOpenLink(link: NoteLink): void {
  editor.openLink(link.noteId, link.target)
}

/** Lines a link target covers in this note, or `null` for an unknown heading. */
function targetLines(target: NoteLinkTarget): { from: number; to: number } | null {
  if (target.kind === 'lines') return target
  if (target.kind === 'note') return null
  const heading = noteHeadings(props.body).find(({ slug }) => slug === target.slug)
  return heading ? { from: heading.line, to: heading.line } : null
}

/** The editor and the preview load on demand: a reveal waits for the panes shown. */
const panesReady = computed(
  () =>
    (!showsEditor.value || editorPane.value !== null) && (!showsPreview.value || previewPane.value !== null)
)

watch(
  () => [editor.reveal, props.note.id, panesReady.value] as const,
  async ([reveal, noteId, ready]) => {
    if (!reveal || reveal.noteId !== noteId || !ready) return
    await nextTick()
    const lines = targetLines(reveal.target)
    editor.reveal = null
    if (!lines) return
    editorPane.value?.revealLines(lines.from, lines.to)
    previewPane.value?.scrollToLine(lines.from)
  },
  { immediate: true }
)
</script>

<template>
  <div class="flex min-h-0 flex-1 gap-3" :class="{ 'flex-col md:flex-row': editor.mode === 'split' }">
    <LazyNoteEditor
      v-if="showsEditor"
      ref="editorPane"
      :note-id="props.note.id"
      :title="props.title ?? props.note.title"
      :body="props.body"
      :read-only="props.readOnly"
      :preferences="editor.preferences"
      :class="{ 'reading-split': editor.mode === 'split' }"
      class="min-w-0 md:basis-1/2"
      @change="emit('change', $event)"
      @scroll="onScroll"
      @cursor="editor.activeLine = $event"
    />
    <LazyNotePreview
      v-if="showsPreview"
      ref="previewPane"
      :note-id="props.note.id"
      :source="props.body"
      :read-only="props.readOnly"
      :highlight-terms="search.active ? search.highlights.body : []"
      :class="[
        `reading-${editor.preferences.readingWidth}`,
        { 'reading-split border-line md:border-l md:pl-3': editor.mode === 'split' },
      ]"
      class="min-w-0 md:basis-1/2"
      @toggle-task="onToggleTask"
      @convert-list="onConvertList"
      @delete-image="onDeleteImage"
      @open-link="onOpenLink"
      @scroll="onPreviewScroll"
    />
  </div>
</template>
