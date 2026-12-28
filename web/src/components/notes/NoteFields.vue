<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { noteStatuses, type Note, type NoteStatus } from '@calepin/shared'
import { notebookOptions } from '@/helpers/notebook_tree'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import BaseSearchSelect from '@/components/base/BaseSearchSelect.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import NoteTagEditor from './NoteTagEditor.vue'

/** Notebook, status and tags of the open note. */
interface Props {
  note: Note
  readOnly: boolean
}

const props = defineProps<Props>()
const { t } = useI18n()
const notebooks = useNotebooksStore()
const notes = useNotesStore()

const notebookChoices = computed(() => notebookOptions(notebooks.all))
const statusChoices = computed(() =>
  noteStatuses.map((status) => ({ value: status, label: t(`notes.status.${status}`) }))
)
</script>

<template>
  <div class="grid grid-cols-2 gap-2 md:max-w-md">
    <BaseSearchSelect
      :model-value="props.note.notebook_id"
      :label="t('notes.editor.notebook')"
      :options="notebookChoices"
      :disabled="props.readOnly"
      @update:model-value="notes.update(props.note.id, { notebook_id: $event })"
    />
    <BaseSelect
      :model-value="props.note.status"
      :label="t('notes.editor.status')"
      :options="statusChoices"
      :disabled="props.readOnly"
      @update:model-value="notes.setStatus([props.note.id], $event as NoteStatus)"
    />
  </div>
  <NoteTagEditor :key="props.note.id" :note-id="props.note.id" :disabled="props.readOnly" />
</template>
