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

/**
 * Notebook, status and tags of the open note: under their labels, or in one
 * compact row (`inline`, issue #308) whose labels are for screen readers.
 */
interface Props {
  note: Note
  readOnly: boolean
  inline?: boolean
}

const props = withDefaults(defineProps<Props>(), { inline: false })
const { t } = useI18n()
const notebooks = useNotebooksStore()
const notes = useNotesStore()

const notebookChoices = computed(() => notebookOptions(notebooks.all))
const statusChoices = computed(() =>
  noteStatuses.map((status) => ({ value: status, label: t(`notes.status.${status}`) }))
)
</script>

<template>
  <div
    :class="props.inline ? 'flex flex-wrap items-start gap-2' : 'flex flex-col gap-2'"
    data-testid="note-fields"
  >
    <div :class="props.inline ? 'contents' : 'grid grid-cols-2 gap-2'">
      <BaseSearchSelect
        :model-value="props.note.notebook_id"
        :label="t('notes.editor.notebook')"
        :hide-label="props.inline"
        :class="{ 'max-w-48': props.inline }"
        :options="notebookChoices"
        :disabled="props.readOnly"
        @update:model-value="notes.update(props.note.id, { notebook_id: $event })"
      />
      <BaseSelect
        :model-value="props.note.status"
        :label="t('notes.editor.status')"
        :hide-label="props.inline"
        :options="statusChoices"
        :disabled="props.readOnly"
        @update:model-value="notes.setStatus([props.note.id], $event as NoteStatus)"
      />
    </div>
    <NoteTagEditor
      :key="props.note.id"
      :note-id="props.note.id"
      :disabled="props.readOnly"
      :inline="props.inline"
      :class="{ 'min-w-40 flex-1': props.inline }"
    />
  </div>
</template>
