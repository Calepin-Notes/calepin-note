<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { noteStatuses, type NoteStatus } from '@calepin/shared'
import { isBlankNote } from '@/helpers/note_text'
import { notebookOptions } from '@/helpers/notebook_tree'
import { useDateFormat } from '@/composables/useDateFormat'
import { useNoteDraft } from '@/composables/useNoteDraft'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import BaseSelect from '@/components/base/BaseSelect.vue'
import NoteActions from './NoteActions.vue'
import NoteTagEditor from './NoteTagEditor.vue'

/**
 * Open note: metadata and a plain Markdown text area. The CodeMirror editor
 * and the preview replace the text area in phase 3.
 */
const { t } = useI18n()
const { format } = useDateFormat()
const navigation = useNavigationStore()
const notebooks = useNotebooksStore()
const notes = useNotesStore()
const note = computed(() => navigation.openNote)
const draft = useNoteDraft(note, (id, changes) => notes.update(id, changes))
/** The draft is saved before the database closes (logout). */
onBeforeUnmount(useLibraryStore().onBeforeStop(draft.flush))
const titleId = useId()
const bodyId = useId()

const titleInput = ref<HTMLInputElement | null>(null)

/** Fires once the opened note is present in the live data. */
watch(
  () => note.value?.id,
  async () => {
    if (!note.value || note.value.trashed_at || !isBlankNote(note.value)) return
    await nextTick()
    titleInput.value?.focus()
  }
)

const readOnly = computed(() => Boolean(note.value?.trashed_at))
const notebookChoices = computed(() => notebookOptions(notebooks.all))
const statusChoices = computed(() =>
  noteStatuses.map((status) => ({ value: status, label: t(`notes.status.${status}`) }))
)
</script>

<template>
  <p v-if="!note" class="m-auto text-sm text-cocoa-soft">{{ t('notes.editor.empty') }}</p>
  <article v-else class="flex min-h-0 flex-1 flex-col gap-4" data-testid="note-panel">
    <header class="flex flex-wrap items-center justify-between gap-2">
      <p class="font-mono text-xs text-cocoa-soft">
        {{
          note.trashed_at
            ? t('notes.editor.trashed', { date: format(note.trashed_at) })
            : t('notes.editor.updated', { date: format(note.updated_at, 'dateTime') })
        }}
      </p>
      <NoteActions :note="note" />
    </header>
    <label :for="titleId" class="sr-only">{{ t('notes.editor.title') }}</label>
    <input
      :id="titleId"
      ref="titleInput"
      :value="draft.title.value"
      :readonly="readOnly"
      :placeholder="t('notes.list.untitled')"
      class="w-full rounded-control bg-transparent font-display text-3xl font-extrabold placeholder:text-cocoa-soft"
      @input="draft.edit({ title: ($event.target as HTMLInputElement).value })"
    />
    <div class="grid gap-3 sm:grid-cols-2">
      <BaseSelect
        :model-value="note.notebook_id"
        :label="t('notes.editor.notebook')"
        :options="notebookChoices"
        :disabled="readOnly"
        @update:model-value="notes.update(note.id, { notebook_id: $event })"
      />
      <BaseSelect
        :model-value="note.status"
        :label="t('notes.editor.status')"
        :options="statusChoices"
        :disabled="readOnly"
        @update:model-value="notes.setStatus([note.id], $event as NoteStatus)"
      />
    </div>
    <NoteTagEditor :key="note.id" :note-id="note.id" :disabled="readOnly" />
    <label :for="bodyId" class="sr-only">{{ t('notes.editor.body') }}</label>
    <textarea
      :id="bodyId"
      :value="draft.body.value"
      :readonly="readOnly"
      :placeholder="t('notes.editor.bodyPlaceholder')"
      class="min-h-64 flex-1 resize-none rounded-control border-2 border-outline bg-white p-4 font-mono text-sm leading-relaxed outline-none focus:border-coral"
      @input="draft.edit({ body: ($event.target as HTMLTextAreaElement).value })"
    />
  </article>
</template>
