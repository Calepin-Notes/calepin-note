<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Pin, PinOff, RotateCcw, Trash2, X } from 'lucide-vue-next'
import type { Note } from '@calepin/shared'
import { useNoteActions } from '@/composables/useNoteActions'
import { useNotesStore } from '@/stores/notes'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'

interface Props {
  note: Note
}

const props = defineProps<Props>()
const { t } = useI18n()
const notes = useNotesStore()
const { duplicateNote, restoreNotes } = useNoteActions()
const confirmDelete = ref(false)
</script>

<template>
  <div class="flex items-center gap-1">
    <template v-if="props.note.trashed_at">
      <BaseIconButton :label="t('notes.editor.restore')" @click="restoreNotes([props.note.id])">
        <RotateCcw class="size-4" aria-hidden="true" />
      </BaseIconButton>
      <BaseIconButton :label="t('notes.editor.deleteForever')" @click="confirmDelete = true">
        <X class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </template>
    <template v-else>
      <BaseIconButton
        :label="props.note.pinned ? t('notes.editor.unpin') : t('notes.editor.pin')"
        :pressed="props.note.pinned"
        @click="notes.update(props.note.id, { pinned: !props.note.pinned })"
      >
        <component :is="props.note.pinned ? PinOff : Pin" class="size-4" aria-hidden="true" />
      </BaseIconButton>
      <BaseIconButton :label="t('notes.editor.duplicate')" @click="duplicateNote(props.note.id)">
        <Copy class="size-4" aria-hidden="true" />
      </BaseIconButton>
      <BaseIconButton :label="t('notes.editor.trash')" @click="notes.trash([props.note.id])">
        <Trash2 class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </template>
    <ConfirmDialog
      v-model:open="confirmDelete"
      :title="t('notes.confirm.deleteForeverTitle')"
      :body="t('notes.confirm.deleteForeverBody', 1)"
      :confirm-label="t('notes.confirm.deleteForever')"
      :cancel-label="t('notes.confirm.cancel')"
      @confirm="notes.deleteForever([props.note.id])"
    />
  </div>
</template>
