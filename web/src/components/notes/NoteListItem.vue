<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bot, Pin } from 'lucide-vue-next'
import type { Tag } from '@calepin/shared'
import { useDateFormat } from '@/composables/useDateFormat'
import { dragTypes, encodeDraggedIds } from '@/helpers/drag'
import type { NoteSummary } from '@/helpers/note_summary'
import type { HighlightTerms } from '@/helpers/note_search'
import BaseCheckbox from '@/components/base/BaseCheckbox.vue'
import ConflictBadge from './ConflictBadge.vue'
import HighlightedText from './HighlightedText.vue'
import NoteStatusBadge from './NoteStatusBadge.vue'
import TagChip from './TagChip.vue'

interface Props {
  note: NoteSummary
  tags: readonly Tag[]
  /** Notebook path, shown when the list mixes notebooks. */
  path: string | null
  active: boolean
  checked: boolean
  /** Ids dragged along with this note (the checked ones). */
  dragIds: readonly string[]
  /** The note is an unresolved conflict copy. */
  conflict?: boolean
  /** Search terms to mark in the title and the excerpt. */
  highlight?: HighlightTerms | null
  /** Part of the body around the first search match, shown instead of the excerpt. */
  snippet?: string | null
  /** An agent is reading or writing the note right now. */
  blinking?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  conflict: false,
  highlight: null,
  snippet: null,
  blinking: false,
})
const emit = defineEmits<{ open: []; toggleCheck: []; openPath: [] }>()
const { t } = useI18n()
const { format } = useDateFormat()

const title = computed(() => props.note.title.trim() || t('notes.list.untitled'))
const excerpt = computed(() => props.snippet ?? props.note.excerpt)

function onDragStart(event: DragEvent) {
  event.dataTransfer?.setData(dragTypes.notes, encodeDraggedIds(props.dragIds))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}
</script>

<template>
  <li
    class="relative flex gap-1 rounded-control border-2 p-1 transition-colors"
    :class="[
      props.active ? 'border-coral bg-white' : 'border-transparent hover:bg-white',
      { 'agent-blink': props.blinking },
    ]"
    :data-agent-blink="props.blinking ? 'true' : undefined"
    draggable="true"
    data-testid="note-item"
    @dragstart="onDragStart"
  >
    <BaseCheckbox
      class="relative z-10"
      :model-value="props.checked"
      :label="t('notes.list.select', { title })"
      @update:model-value="emit('toggleCheck')"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-1 pr-2 pb-2">
      <!-- The open button's ::after stretches over the whole card: the full
           card opens the note; the checkbox and path button sit above it. -->
      <button
        type="button"
        data-note-open
        class="flex min-h-11 min-w-0 items-center gap-2 text-left after:absolute after:inset-0 after:rounded-control"
        :class="props.active ? 'font-extrabold' : 'font-medium'"
        :aria-current="props.active ? 'true' : undefined"
        @click="emit('open')"
      >
        <Pin v-if="props.note.pinned" class="size-3.5 shrink-0 text-coral-deep" aria-hidden="true" />
        <HighlightedText class="truncate" :text="title" :terms="props.highlight?.title" />
        <span v-if="props.note.pinned" class="sr-only">{{ t('notes.list.pinned') }}</span>
        <span
          v-if="props.note.agent_unread"
          class="ml-auto flex shrink-0 items-center gap-1 rounded-pill bg-butter px-1.5 font-mono text-xs text-cocoa"
          data-testid="note-agent-unread"
        >
          <Bot class="size-3.5" aria-hidden="true" />
          {{ t('notes.list.agentUnread') }}
        </span>
      </button>
      <p v-if="excerpt" class="truncate text-sm text-cocoa-soft" data-testid="note-excerpt">
        <HighlightedText :text="excerpt" :terms="props.highlight?.body" />
      </p>
      <div class="flex flex-wrap items-center gap-1.5">
        <time class="font-mono text-xs text-cocoa-soft" :datetime="props.note.updated_at">{{
          format(props.note.updated_at)
        }}</time>
        <ConflictBadge v-if="props.conflict" />
        <NoteStatusBadge :status="props.note.status" />
        <TagChip v-for="tag in props.tags" :key="tag.id" :tag="tag" />
        <button
          v-if="props.path"
          type="button"
          class="relative z-10 flex max-w-full min-w-0 font-mono text-xs text-cocoa-soft underline-offset-2 before:absolute before:-inset-x-1 before:-inset-y-3.5 hover:text-cocoa hover:underline"
          :aria-label="t('notes.list.openPath', { path: props.path })"
          @click="emit('openPath')"
        >
          <span class="truncate">{{ props.path }}</span>
        </button>
      </div>
    </div>
  </li>
</template>
