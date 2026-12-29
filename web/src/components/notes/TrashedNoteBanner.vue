<script setup lang="ts">
import { nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArchiveRestore } from 'lucide-vue-next'
import { focusMainIfLost } from '@/helpers/skip_link'
import { useDateFormat } from '@/composables/useDateFormat'
import { useNoteActions } from '@/composables/useNoteActions'
import BaseButton from '@/components/base/BaseButton.vue'

/** At the top of an open note of the trash: since when, and Restore. */
interface Props {
  noteId: string
  trashedAt: string
}

const props = defineProps<Props>()
const { t } = useI18n()
const { format } = useDateFormat()
const { restoreNotes } = useNoteActions()

async function restore(): Promise<void> {
  await restoreNotes([props.noteId])
  await nextTick()
  focusMainIfLost()
}
</script>

<template>
  <div
    class="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface-muted px-3 py-1.5 text-ui"
    data-testid="trashed-note-banner"
  >
    <p>{{ t('notes.editor.trashed', { date: format(props.trashedAt) }) }}</p>
    <BaseButton @click="restore">
      <ArchiveRestore class="size-4" aria-hidden="true" />
      {{ t('notes.editor.restore') }}
    </BaseButton>
  </div>
</template>
