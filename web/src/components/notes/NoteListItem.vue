<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pin } from 'lucide-vue-next'
import type { Note, Tag } from '@calepin/shared'
import { useDateFormat } from '@/composables/useDateFormat'
import { dragTypes, encodeDraggedIds } from '@/helpers/drag'
import { noteExcerpt } from '@/helpers/note_text'
import BaseCheckbox from '@/components/base/BaseCheckbox.vue'
import ConflictBadge from './ConflictBadge.vue'
import NoteStatusBadge from './NoteStatusBadge.vue'
import TagChip from './TagChip.vue'

interface Props {
  note: Note
  tags: readonly Tag[]
  /** Notebook path, shown when the list mixes notebooks. */
  path: string | null
  active: boolean
  checked: boolean
  /** Ids dragged along with this note (the checked ones). */
  dragIds: readonly string[]
  /** The note is an unresolved conflict copy. */
  conflict?: boolean
}

const props = withDefaults(defineProps<Props>(), { conflict: false })
const emit = defineEmits<{ open: []; toggleCheck: []; openPath: [] }>()
const { t } = useI18n()
const { format } = useDateFormat()

const title = computed(() => props.note.title.trim() || t('notes.list.untitled'))
const excerpt = computed(() => noteExcerpt(props.note.body))

function onDragStart(event: DragEvent) {
  event.dataTransfer?.setData(dragTypes.notes, encodeDraggedIds(props.dragIds))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}
</script>

<template>
  <li
    class="flex gap-1 rounded-control border-2 p-1 transition-colors"
    :class="props.active ? 'border-coral bg-white' : 'border-transparent hover:bg-white'"
    draggable="true"
    data-testid="note-item"
    @dragstart="onDragStart"
  >
    <BaseCheckbox
      :model-value="props.checked"
      :label="t('notes.list.select', { title })"
      @update:model-value="emit('toggleCheck')"
    />
    <div class="flex min-w-0 flex-1 flex-col gap-1 py-2 pr-2">
      <button
        type="button"
        class="flex min-w-0 items-center gap-2 text-left font-semibold"
        :aria-current="props.active ? 'true' : undefined"
        @click="emit('open')"
      >
        <Pin
          v-if="props.note.pinned"
          class="size-3.5 shrink-0 text-coral-deep"
          :aria-label="t('notes.list.pinned')"
        />
        <span class="truncate">{{ title }}</span>
      </button>
      <p v-if="excerpt" class="truncate text-sm text-cocoa-soft">{{ excerpt }}</p>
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
          class="truncate font-mono text-xs text-cocoa-soft underline-offset-2 hover:text-cocoa hover:underline"
          :aria-label="t('notes.list.openPath', { path: props.path })"
          @click="emit('openPath')"
        >
          {{ props.path }}
        </button>
      </div>
    </div>
  </li>
</template>
