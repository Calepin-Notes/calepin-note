<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { brand } from '@calepin/shared/brand'
import { fieldLimits } from '@/helpers/field_limits'
import { isBlankNote } from '@/helpers/note_text'
import { useDateFormat } from '@/composables/useDateFormat'
import { useNoteDraft } from '@/composables/useNoteDraft'
import { useScreen } from '@/composables/useScreen'
import { useEditorStore } from '@/stores/editor'
import { useLibraryStore } from '@/stores/library'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useSharesStore } from '@/stores/shares'
import { useSyncStore } from '@/stores/sync'
import EditorHeader from '@/components/editor/EditorHeader.vue'
import NoteBody from '@/components/editor/NoteBody.vue'
import ExportNotice from '@/components/export/ExportNotice.vue'
import EmptyNoteTemplateButton from '@/components/templates/EmptyNoteTemplateButton.vue'
import SharedBadge from '@/components/share/SharedBadge.vue'
import ConflictBanner from './ConflictBanner.vue'
import NoteFields from './NoteFields.vue'
import NotePanelEmpty from './NotePanelEmpty.vue'
import PhoneNoteDetails from './PhoneNoteDetails.vue'
import TrashedNoteBanner from './TrashedNoteBanner.vue'

/**
 * Open note: header, title, notebook, status, tags, then the Markdown body
 * in the editor and/or the preview (SPEC §8.1, §8.2). Slot `header-start`:
 * what comes first in the header (the button of the note list), kept without an
 * open note.
 */
const { t } = useI18n()
const { format } = useDateFormat()
const { isPhone } = useScreen()
const editor = useEditorStore()
const navigation = useNavigationStore()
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

/** A phone tells the date in the details; in the trash, the banner has its own. */
const showsDate = computed(() => !isPhone.value && !readOnly.value)
const showsShared = computed(() =>
  Boolean(note.value && !note.value.trashed_at && shares.isShared(note.value.id))
)
const readOnly = computed(() => Boolean(note.value?.trashed_at))
/**
 * Another note is being read while the panel still shows the previous one:
 * no typing meanwhile, it would go to the wrong note (issue #279).
 */
const locked = computed(() => readOnly.value || navigation.currentNote === null)
/** Nothing typed yet: a template can fill the note (SPEC §8.6). */
const isEmpty = computed(() => isBlankNote({ title: draft.title.value, body: draft.body.value }))
</script>

<template>
  <div v-if="!note" class="flex min-h-0 flex-1 flex-col">
    <h1 class="sr-only">{{ brand.name }}</h1>
    <div v-if="$slots['header-start']" class="flex items-center"><slot name="header-start" /></div>
    <NotePanelEmpty />
  </div>
  <article
    v-else
    class="reading-aligned flex min-h-0 flex-1 flex-col gap-2 max-md:gap-1"
    data-testid="note-panel"
    :data-saved="draft.saved.value"
  >
    <!-- The title is a field, not a heading: the page still needs one (issue #332). -->
    <h1 class="sr-only" data-testid="note-page-title">
      {{ draft.title.value.trim() || t('notes.list.untitled') }}
    </h1>
    <EditorHeader :note="note" :body="draft.body.value">
      <template #start><slot name="header-start" /></template>
    </EditorHeader>
    <TrashedNoteBanner v-if="note.trashed_at" :note-id="note.id" :trashed-at="note.trashed_at" />
    <ConflictBanner v-if="conflict" :conflict="conflict" />
    <ExportNotice :scopes="['note']" />
    <!-- Same width and left edge as the text below. -->
    <div
      class="reading-column flex flex-col gap-2 max-md:gap-1"
      :class="[`reading-${editor.preferences.readingWidth}`, { 'reading-split': editor.mode === 'split' }]"
      data-testid="note-heading"
    >
      <p v-if="showsDate || showsShared" class="flex flex-wrap items-center gap-2 text-xs text-ink-soft">
        <template v-if="showsDate">{{
          t('notes.editor.updated', { date: format(note.updated_at, 'dateTime') })
        }}</template>
        <SharedBadge v-if="showsShared" />
      </p>
      <label :for="titleId" class="sr-only">{{ t('notes.editor.title') }}</label>
      <input
        :id="titleId"
        ref="titleInput"
        :value="draft.title.value"
        :readonly="locked"
        :maxlength="fieldLimits.title"
        :placeholder="t('notes.list.untitled')"
        class="w-full rounded-control bg-transparent font-display text-2xl font-extrabold"
        @input="draft.edit({ title: ($event.target as HTMLInputElement).value })"
      />
      <PhoneNoteDetails v-if="isPhone" :note="note" :read-only="readOnly" />
      <NoteFields v-else inline :note="note" :read-only="readOnly" />
      <EmptyNoteTemplateButton v-if="isEmpty && !readOnly" :note-id="note.id" />
    </div>
    <NoteBody
      :note="note"
      :title="draft.title.value"
      :body="draft.body.value"
      :read-only="locked"
      @change="draft.edit({ body: $event })"
    />
  </article>
</template>
