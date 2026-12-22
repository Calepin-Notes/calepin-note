<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronRight } from 'lucide-vue-next'
import type { Note } from '@calepin/shared'
import { useDateFormat } from '@/composables/useDateFormat'
import { useLayoutStore } from '@/stores/layout'
import { useNotebooksStore } from '@/stores/notebooks'
import { useTagsStore } from '@/stores/tags'
import NoteFields from './NoteFields.vue'

/**
 * Details of the open note on a phone (issue #55): one line tells the
 * notebook, the status and the tags; it unfolds to change them. Folded at
 * first, then as the user left it on this device.
 */
interface Props {
  note: Note
  readOnly: boolean
}

const props = defineProps<Props>()
const { t } = useI18n()
const { format } = useDateFormat()
const layout = useLayoutStore()
const notebooks = useNotebooksStore()
const tags = useTagsStore()
const contentId = useId()

const summary = computed(() =>
  [
    notebooks.byId.get(props.note.notebook_id)?.name,
    props.note.status === 'none' ? undefined : t(`notes.status.${props.note.status}`),
    ...tags.tagsOf(props.note.id).map((tag) => `#${tag.name}`),
  ]
    .filter(Boolean)
    .join(' · ')
)
</script>

<template>
  <div class="flex flex-col gap-2" data-testid="note-details">
    <button
      type="button"
      class="flex min-h-11 w-full min-w-0 items-center gap-1 text-left text-xs text-cocoa-soft"
      :aria-expanded="layout.noteDetailsOpen"
      :aria-controls="layout.noteDetailsOpen ? contentId : undefined"
      @click="layout.noteDetailsOpen = !layout.noteDetailsOpen"
    >
      <component
        :is="layout.noteDetailsOpen ? ChevronDown : ChevronRight"
        class="size-4 shrink-0"
        aria-hidden="true"
      />
      <span class="shrink-0 font-semibold">{{ t('notes.editor.details') }}</span>
      <span class="truncate" data-testid="note-details-summary">{{ summary }}</span>
    </button>
    <div v-if="layout.noteDetailsOpen" :id="contentId" class="flex flex-col gap-2">
      <NoteFields :note="props.note" :read-only="props.readOnly" />
      <p class="text-xs text-cocoa-soft">
        {{ t('notes.editor.updated', { date: format(props.note.updated_at, 'dateTime') }) }}
      </p>
    </div>
  </div>
</template>
