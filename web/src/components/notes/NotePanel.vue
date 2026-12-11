<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { noteStatuses, type NoteStatus } from '@calepin/shared'
import { fieldLimits } from '@/helpers/field_limits'
import { isBlankNote } from '@/helpers/note_text'
import { notebookOptions } from '@/helpers/notebook_tree'
import { useDateFormat } from '@/composables/useDateFormat'
import { useNoteDraft } from '@/composables/useNoteDraft'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useSharesStore } from '@/stores/shares'
import { useSyncStore } from '@/stores/sync'
import BaseSearchSelect from '@/components/base/BaseSearchSelect.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import EditorHeader from '@/components/editor/EditorHeader.vue'
import NoteBody from '@/components/editor/NoteBody.vue'
import ExportNotice from '@/components/export/ExportNotice.vue'
import EmptyNoteTemplateButton from '@/components/templates/EmptyNoteTemplateButton.vue'
import SharedBadge from '@/components/share/SharedBadge.vue'
import ConflictBanner from './ConflictBanner.vue'
import NoteTagEditor from './NoteTagEditor.vue'

/**
 * Open note: header, title, notebook, status, tags, then the Markdown body
 * in the editor and/or the preview (SPEC §8.1, §8.2). Slot `header-start`:
 * a button placed first in the header (the phone's back button).
 */
const { t } = useI18n()
const { format } = useDateFormat()
const navigation = useNavigationStore()
const notebooks = useNotebooksStore()
const notes = useNotesStore()
const sync = useSyncStore()
const shares = useSharesStore()
const note = computed(() => navigation.openNote)
const conflict = computed(() => (note.value ? (sync.conflictByCopyId.get(note.value.id) ?? null) : null))
const draft = useNoteDraft(note, notes.saveDraft, { keepCopy: notes.keepDraftCopy })
/** The draft is saved before the database closes (logout). */
onBeforeUnmount(useLibraryStore().onBeforeStop(draft.flush))
const titleId = useId()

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
/** Nothing typed yet: a template can fill the note (SPEC §8.6). */
const isEmpty = computed(() => isBlankNote({ title: draft.title.value, body: draft.body.value }))
const notebookChoices = computed(() => notebookOptions(notebooks.all))
const statusChoices = computed(() =>
  noteStatuses.map((status) => ({ value: status, label: t(`notes.status.${status}`) }))
)
</script>

<template>
  <p v-if="!note" class="m-auto text-cocoa-soft">{{ t('notes.editor.empty') }}</p>
  <article
    v-else
    class="flex min-h-0 flex-1 flex-col gap-2"
    data-testid="note-panel"
    :data-saved="draft.saved.value"
  >
    <EditorHeader :note="note" :body="draft.body.value">
      <template #start><slot name="header-start" /></template>
    </EditorHeader>
    <ConflictBanner v-if="conflict" :conflict="conflict" />
    <ExportNotice :scopes="['note']" />
    <p class="flex flex-wrap items-center gap-2 text-xs text-cocoa-soft">
      {{
        note.trashed_at
          ? t('notes.editor.trashed', { date: format(note.trashed_at) })
          : t('notes.editor.updated', { date: format(note.updated_at, 'dateTime') })
      }}
      <SharedBadge v-if="!note.trashed_at && shares.isShared(note.id)" />
    </p>
    <label :for="titleId" class="sr-only">{{ t('notes.editor.title') }}</label>
    <input
      :id="titleId"
      ref="titleInput"
      :value="draft.title.value"
      :readonly="readOnly"
      :maxlength="fieldLimits.title"
      :placeholder="t('notes.list.untitled')"
      class="w-full rounded-control bg-transparent font-display text-2xl font-bold placeholder:text-cocoa-soft"
      @input="draft.edit({ title: ($event.target as HTMLInputElement).value })"
    />
    <div class="grid grid-cols-2 gap-2">
      <BaseSearchSelect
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
    <EmptyNoteTemplateButton v-if="isEmpty && !readOnly" :note-id="note.id" />
    <NoteBody
      :note="note"
      :title="draft.title.value"
      :body="draft.body.value"
      :read-only="readOnly"
      @change="draft.edit({ body: $event })"
    />
  </article>
</template>
