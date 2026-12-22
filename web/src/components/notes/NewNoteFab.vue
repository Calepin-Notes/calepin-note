<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { SquarePen } from 'lucide-vue-next'
import { useNoteActions } from '@/composables/useNoteActions'

/**
 * Floating "New note" button of the phone layout, over the notebooks and the
 * note list: the note goes where the current view puts it.
 */
const { t } = useI18n()
const { newNote } = useNoteActions()
</script>

<template>
  <button
    type="button"
    class="absolute right-4 bottom-4 z-10 inline-flex size-14 items-center justify-center rounded-pill bg-coral-deep text-cream shadow-float transition-colors hover:inset-ring-2 hover:inset-ring-white/35"
    :aria-label="t('notes.list.newNote')"
    :title="t('notes.list.newNote')"
    data-testid="new-note"
    data-tour="new-note"
    @click="newNote"
  >
    <SquarePen class="size-6" aria-hidden="true" />
  </button>
</template>
