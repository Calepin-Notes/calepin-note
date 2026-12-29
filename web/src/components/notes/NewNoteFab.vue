<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { SquarePen } from 'lucide-vue-next'
import { useNoteActions } from '@/composables/useNoteActions'
import { useNavigationStore } from '@/stores/navigation'
import BaseTooltip from '@/components/base/BaseTooltip.vue'

/**
 * Floating "New note" button of the phone layout, over the notebooks and the
 * note list: the note goes where the current view puts it. Disabled until the
 * notebooks are read from the device: a tap would do nothing.
 */
const { t } = useI18n()
const { createNote } = useNoteActions()
const navigation = useNavigationStore()
const button = ref<HTMLButtonElement | null>(null)
</script>

<template>
  <button
    ref="button"
    type="button"
    class="absolute right-4 bottom-4 z-10 inline-flex size-14 items-center justify-center rounded-pill bg-accent-strong text-page shadow-float transition-colors hover:inset-ring-2 hover:inset-ring-surface/35 disabled:opacity-50"
    :disabled="!navigation.newNoteNotebook"
    :aria-label="t('notes.list.newNote')"
    data-testid="new-note"
    data-tour="new-note"
    @click="createNote"
  >
    <SquarePen class="size-6" aria-hidden="true" />
    <BaseTooltip :anchor="button" :text="t('notes.list.newNote')" />
  </button>
</template>
