<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bot, Pin } from 'lucide-vue-next'
import type { Tag } from '@calepin/shared'
import { useDateFormat } from '@/composables/useDateFormat'
import { useMinuteClock } from '@/composables/useMinuteClock'
import { dragTypes, encodeDraggedIds, externalDragType, noteDragText, type DraggedNote } from '@/helpers/drag'
import type { NoteSummary } from '@/helpers/note_summary'
import type { HighlightTerms } from '@/helpers/note_search'
import BaseCheckbox from '@/components/base/BaseCheckbox.vue'
import HighlightedText from './HighlightedText.vue'
import NoteBadges from './NoteBadges.vue'

interface Props {
  note: NoteSummary
  tags: readonly Tag[]
  /** Notebook path, shown when the list mixes notebooks. */
  path: string | null
  active: boolean
  checked: boolean
  /**
   * Notes dragged along with this one (the checked ones): moved onto a
   * notebook in the app, dropped as Markdown links in another app, or as
   * their Markdown with Option/Alt held once their bodies are read.
   */
  dragNotes: readonly DraggedNote[]
  /** The note is an unresolved conflict copy. */
  conflict?: boolean
  /** The note has an active public link. */
  shared?: boolean
  /** Search terms to mark in the title and the excerpt. */
  highlight?: HighlightTerms | null
  /** Part of the body around the first search match, shown instead of the excerpt. */
  snippet?: string | null
  /** An agent is reading or writing the note right now. */
  blinking?: boolean
  /**
   * Phone (issue #57): the date and the excerpt share a line, and the path
   * is plain text, so that a tap anywhere means the note.
   */
  compact?: boolean
  /** Shows the checkbox; on a phone, a tap on the row then checks the note. */
  selectable?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  conflict: false,
  shared: false,
  highlight: null,
  snippet: null,
  blinking: false,
  compact: false,
  selectable: true,
})
const emit = defineEmits<{
  open: []
  toggleCheck: []
  openPath: []
  /** A drag may start: the list reads the bodies of the dragged notes. */
  prepareDrag: []
}>()
const { t } = useI18n()
const { format, relative } = useDateFormat()
const clock = useMinuteClock()

const title = computed(() => props.note.title.trim() || t('notes.list.untitled'))
/** A phone's row has a third line only when there is something to tell. */
const hasMarks = computed(
  () =>
    props.conflict ||
    props.shared ||
    props.note.status !== 'none' ||
    props.tags.length > 0 ||
    props.path !== null
)
const excerpt = computed(() => props.snippet ?? props.note.excerpt)

function onDragStart(event: DragEvent) {
  const transfer = event.dataTransfer
  if (!transfer) return
  transfer.setData(dragTypes.notes, encodeDraggedIds(props.dragNotes.map((note) => note.id)))
  // Option/Alt held: the notes' Markdown, to hand instructions to an agent.
  transfer.setData(externalDragType, noteDragText(props.dragNotes, event.altKey))
  // Moved onto a notebook in the app, copied as text into another app.
  transfer.effectAllowed = 'copyMove'
}
</script>

<template>
  <li
    class="group relative flex gap-1 border-b border-outline py-2 pr-3 transition-colors"
    :class="[
      props.active ? 'bg-selected' : 'hover:bg-butter',
      props.selectable ? 'pl-1' : 'pl-3',
      { 'agent-blink': props.blinking },
    ]"
    :data-agent-blink="props.blinking ? 'true' : undefined"
    draggable="true"
    data-testid="note-item"
    @pointerdown="emit('prepareDrag')"
    @dragstart="onDragStart"
  >
    <BaseCheckbox
      v-if="props.selectable"
      class="relative z-10"
      :model-value="props.checked"
      :label="t('notes.list.select', { title })"
      @update:model-value="emit('toggleCheck')"
    />
    <div class="flex min-w-0 flex-1 flex-col">
      <button
        v-if="props.path && !props.compact"
        type="button"
        class="relative z-10 flex max-w-full min-w-0 self-start text-xs text-cocoa-soft underline-offset-2 before:absolute before:-inset-x-1 before:-inset-y-1 hover:text-cocoa hover:underline pointer-coarse:before:-top-2 pointer-coarse:before:-bottom-5"
        :aria-label="t('notes.list.openPath', { path: props.path })"
        @click="emit('openPath')"
      >
        <span class="truncate">{{ props.path }}</span>
      </button>
      <!-- The open button's ::after stretches over the whole row: the full
           row opens the note; the checkbox and path button sit above it. -->
      <button
        type="button"
        data-note-open
        class="flex min-w-0 items-center gap-1.5 text-left after:absolute after:inset-0"
        :class="[
          props.active ? 'font-extrabold' : 'font-semibold',
          { 'min-h-7 pointer-coarse:min-h-11': !props.compact },
        ]"
        :aria-pressed="props.compact && props.selectable ? props.checked : undefined"
        :aria-current="props.active ? 'true' : undefined"
        @click="emit('open')"
      >
        <Pin v-if="props.note.pinned" class="size-3.5 shrink-0 text-coral-deep" aria-hidden="true" />
        <HighlightedText class="truncate" :text="title" :terms="props.highlight?.title" />
        <span v-if="props.note.pinned" class="sr-only">{{ t('notes.list.pinned') }}</span>
        <span
          v-if="props.note.agent_unread"
          class="ml-auto flex shrink-0 items-center gap-1 rounded-pill bg-butter px-1.5 font-mono text-xs font-normal text-cocoa"
          data-testid="note-agent-unread"
        >
          <Bot class="size-3.5" aria-hidden="true" />
          {{ t('notes.list.agentUnread') }}
        </span>
      </button>
      <div class="flex items-center gap-1.5" :class="props.compact ? 'min-w-0' : 'flex-wrap text-xs'">
        <!-- coral-deep is legible on the list only: on the selected or hovered
             row (selected, butter) the date turns cocoa-soft (4.5:1). -->
        <time
          :class="[
            props.active ? 'text-cocoa-soft' : 'text-coral-deep group-hover:text-cocoa-soft',
            { 'shrink-0 text-xs': props.compact },
          ]"
          :datetime="props.note.updated_at"
          :title="format(props.note.updated_at, 'dateTime')"
          >{{ relative(props.note.updated_at, clock) }}</time
        >
        <span v-if="props.compact && excerpt" class="truncate text-cocoa-soft" data-testid="note-excerpt">
          <HighlightedText :text="excerpt" :terms="props.highlight?.body" />
        </span>
        <NoteBadges
          v-if="!props.compact"
          :status="props.note.status"
          :tags="props.tags"
          :conflict="props.conflict"
          :shared="props.shared"
        />
      </div>
      <div v-if="props.compact && hasMarks" class="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
        <span v-if="props.path" class="max-w-full truncate text-cocoa-soft">{{ props.path }}</span>
        <NoteBadges
          :status="props.note.status"
          :tags="props.tags"
          :conflict="props.conflict"
          :shared="props.shared"
        />
      </div>
      <p v-if="excerpt && !props.compact" class="mt-0.5 truncate text-cocoa-soft" data-testid="note-excerpt">
        <HighlightedText :text="excerpt" :terms="props.highlight?.body" />
      </p>
    </div>
  </li>
</template>
