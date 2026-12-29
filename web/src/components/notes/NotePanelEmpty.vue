<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { SquarePen } from 'lucide-vue-next'
import { allowsNewNotes } from '@/helpers/note_filters'
import { useNoteActions } from '@/composables/useNoteActions'
import { useNavigationStore } from '@/stores/navigation'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseEmptyState from '@/components/base/BaseEmptyState.vue'

/** The editor pane without an open note: pick one, or write one where the view allows it. */
const { t } = useI18n()
const navigation = useNavigationStore()
const { createNote } = useNoteActions()

const canCreate = computed(() => allowsNewNotes(navigation.view))
/** Nothing to pick in an empty list: no hint then. */
const hint = computed(() => {
  if (navigation.visibleNotes.length === 0) return undefined
  return t(canCreate.value ? 'notes.empty.editor.hint' : 'notes.empty.editor.hintReadOnly')
})
</script>

<template>
  <BaseEmptyState centered :text="t('notes.empty.editor.text')" :hint="hint" data-testid="note-panel-empty">
    <template v-if="canCreate" #default>
      <BaseButton variant="secondary" :disabled="!navigation.newNoteNotebook" @click="createNote">
        <SquarePen class="size-4" aria-hidden="true" />
        {{ t('notes.empty.create') }}
      </BaseButton>
    </template>
  </BaseEmptyState>
</template>
