<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { NoteRevisionSummary } from '@calepin/shared'
import { useDateFormat } from '@/composables/useDateFormat'
import { isOwnRevision } from '@/helpers/note_revisions'

/** Revisions of a note, newest first; one is selected for the diff. */
interface Props {
  revisions: readonly NoteRevisionSummary[]
  selectedId: string | null
}

const props = defineProps<Props>()
const emit = defineEmits<{ select: [id: string] }>()
const { t } = useI18n()
const { format } = useDateFormat()
</script>

<template>
  <ul :aria-label="t('sync.history.list')" class="flex flex-col gap-1" data-testid="revision-list">
    <li v-for="revision in props.revisions" :key="revision.id">
      <button
        type="button"
        class="flex min-h-7 pointer-coarse:min-h-11 w-full flex-col rounded-control border px-3 py-2 text-left transition-colors"
        :class="
          revision.id === props.selectedId ? 'border-cocoa bg-selected' : 'border-transparent hover:bg-white'
        "
        :aria-pressed="revision.id === props.selectedId"
        @click="emit('select', revision.id)"
      >
        <span class="font-semibold">{{ t('sync.history.revision', { n: revision.revision }) }}</span>
        <time class="font-mono text-xs text-cocoa-soft" :datetime="revision.created_at">{{
          format(revision.created_at, 'dateTime')
        }}</time>
        <span class="text-xs text-cocoa-soft">{{
          isOwnRevision(revision)
            ? t('sync.history.byAuthor', { author: t('sync.history.you') })
            : t('sync.history.byAgent', { name: revision.author })
        }}</span>
      </button>
    </li>
  </ul>
</template>
