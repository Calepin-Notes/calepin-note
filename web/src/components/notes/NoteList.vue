<script setup lang="ts">
import { computed, ref, shallowRef, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { NoteView } from '@/helpers/note_filters'
import type { DraggedNote } from '@/helpers/drag'
import { notebookPathLabels } from '@/helpers/notebook_tree'
import { useNoteActions } from '@/composables/useNoteActions'
import { useScreen } from '@/composables/useScreen'
import { noteRowEstimate, phoneNoteRowEstimate, useVirtualNoteList } from '@/composables/useVirtualNoteList'
import { useNavigationStore } from '@/stores/navigation'
import { useSearchStore } from '@/stores/search'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useSyncStore } from '@/stores/sync'
import { useSharesStore } from '@/stores/shares'
import { useAgentsStore } from '@/stores/agents'
import { useTagsStore } from '@/stores/tags'
import { useLibraryStore } from '@/stores/library'
import BaseCheckbox from '@/components/base/BaseCheckbox.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import NoteBulkBar from './NoteBulkBar.vue'
import NoteListItem from './NoteListItem.vue'
import NoteListToolbar from './NoteListToolbar.vue'

/** Slot `header-start`: a button placed first in the toolbar (the phone's back button). */
const { t } = useI18n()
const { isPhone } = useScreen()
const navigation = useNavigationStore()
const notebooks = useNotebooksStore()
const notes = useNotesStore()
const tags = useTagsStore()
const sync = useSyncStore()
const shares = useSharesStore()
const agents = useAgentsStore()
const library = useLibraryStore()
const search = useSearchStore()
const { createNote, emptyTrash } = useNoteActions()
const confirmEmptyTrash = ref(false)
/** Empty-list message of the views that have their own. */
const emptyKeys: Partial<Record<NoteView['kind'], string>> = {
  trash: 'notes.list.emptyTrash',
  conflicts: 'notes.list.emptyConflicts',
}

const list = computed(() => navigation.visibleNotes)
const ids = computed(() => list.value.map((note) => note.id))
const scroller = ref<HTMLElement | null>(null)
const { rows, padding, measure, onKeydown } = useVirtualNoteList({
  scroller,
  ids,
  activeId: toRef(navigation, 'openNoteId'),
  estimate: computed(() => (isPhone.value ? phoneNoteRowEstimate : noteRowEstimate)),
})
/** The notes of the rendered rows only. */
const rendered = computed(() =>
  rows.value.flatMap((row) => {
    const note = list.value[row.index]
    return note ? [{ row, note }] : []
  })
)
const emptyMessage = computed(() => {
  if (search.pending) return t('notes.search.searching')
  return search.active
    ? t('notes.search.noResults', { query: search.query.trim() })
    : t(emptyKeys[navigation.view.kind] ?? 'notes.list.empty')
})
const highlight = computed(() => (search.active ? search.highlights : null))
/** Snippets of the rendered results, computed when they or the query change, not on every render. */
const snippets = computed(() =>
  search.active ? new Map(rendered.value.map(({ note }) => [note.id, search.snippetOf(note)])) : null
)
/** A phone shows the checkboxes in its selection mode only. */
const selectable = computed(() => !isPhone.value || navigation.selecting)
const checkedCount = computed(() => navigation.checkedIds.size)
const allChecked = computed(() => list.value.length > 0 && checkedCount.value === list.value.length)
const paths = computed(() => (navigation.showsPaths ? notebookPathLabels(notebooks.all) : null))

/** A tap on a row: opens the note, or checks it in a phone's selection mode. */
function choose(id: string): void {
  if (isPhone.value && navigation.selecting) navigation.toggleChecked(id)
  else navigation.open(id)
}

/** Ids of the notes a drag from this row carries: the checked ones when it is one of them. */
function dragIdsFor(id: string): string[] {
  return navigation.checkedIds.has(id) ? [...navigation.checkedIds] : [id]
}

/**
 * Bodies of the notes a drag may carry, read when the pointer goes down on a
 * row: the list holds no bodies (SPEC §12) and a drag sets its data at once.
 */
const dragBodies = shallowRef<ReadonlyMap<string, string>>(new Map())

let dragRead = 0

async function prepareDrag(id: string): Promise<void> {
  const current = ++dragRead
  dragBodies.value = new Map()
  try {
    const read = await library.readNotes(dragIdsFor(id))
    // A later press on another row wins over this read.
    if (current === dragRead) dragBodies.value = new Map(read.map((note) => [note.id, note.body]))
  } catch {
    // Unreadable bodies: the drag drops the links.
  }
}

/** The notes a drag from this row carries, with their bodies once read. */
function dragNotesFor(id: string): DraggedNote[] {
  return dragIdsFor(id).map((noteId) => ({
    id: noteId,
    title: notes.byId.get(noteId)?.title.trim() || t('notes.list.untitled'),
    body: dragBodies.value.get(noteId),
  }))
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <NoteListToolbar
      class="px-3 pb-2 max-md:px-2"
      @create="createNote"
      @empty-trash="confirmEmptyTrash = true"
    >
      <template #start><slot name="header-start" /></template>
    </NoteListToolbar>
    <NoteBulkBar v-if="checkedCount > 0 && !isPhone" class="mx-2 mb-2" />
    <div v-if="list.length > 0 && selectable" class="flex items-center gap-1 border-y border-outline pl-1">
      <BaseCheckbox
        :model-value="allChecked"
        :indeterminate="checkedCount > 0 && !allChecked"
        :label="t('notes.list.selectAll')"
        @update:model-value="navigation.setAllChecked"
      />
      <span class="text-xs text-cocoa-soft">{{ t('notes.list.selectAll') }}</span>
    </div>
    <p v-if="list.length === 0" class="px-3 py-2 text-cocoa-soft" data-testid="note-list-empty">
      {{ emptyMessage }}
    </p>
    <!-- Virtualized (SPEC §12): only the rows in view are rendered, between
         two spacers; each row tells its place in the whole list. -->
    <div
      v-else
      ref="scroller"
      class="min-h-24 flex-1 overflow-y-auto max-md:border-t max-md:border-outline max-md:pb-20"
      data-testid="note-list-scroller"
    >
      <ul
        class="flex flex-col"
        :style="{ paddingTop: `${padding.top}px`, paddingBottom: `${padding.bottom}px` }"
        data-testid="note-list"
        @keydown="onKeydown"
      >
        <NoteListItem
          v-for="{ row, note } in rendered"
          :key="note.id"
          :ref="measure"
          :data-index="row.index"
          :aria-setsize="list.length"
          :aria-posinset="row.index + 1"
          :note="note"
          :tags="tags.tagsOf(note.id)"
          :path="paths?.get(note.notebook_id) ?? null"
          :active="navigation.openNoteId === note.id"
          :compact="isPhone"
          :selectable="selectable"
          :checked="navigation.checkedIds.has(note.id)"
          :drag-notes="dragNotesFor(note.id)"
          :conflict="sync.conflictByCopyId.has(note.id)"
          :shared="note.trashed_at === null && shares.isShared(note.id)"
          :highlight="highlight"
          :snippet="snippets?.get(note.id) ?? null"
          :blinking="agents.blinking.has(note.id)"
          @prepare-drag="prepareDrag(note.id)"
          @open="choose(note.id)"
          @toggle-check="navigation.toggleChecked(note.id)"
          @open-path="navigation.show({ kind: 'notebook', id: note.notebook_id })"
        />
      </ul>
    </div>
    <!-- Phone: under the list, so that checking a note never moves the rows. -->
    <NoteBulkBar v-if="checkedCount > 0 && isPhone" class="shrink-0 border-t border-outline" />
    <ConfirmDialog
      v-model:open="confirmEmptyTrash"
      danger
      :title="t('notes.confirm.emptyTrashTitle')"
      :body="t('notes.confirm.emptyTrashBody')"
      :confirm-label="t('notes.confirm.deleteForever')"
      :cancel-label="t('notes.confirm.cancel')"
      @confirm="emptyTrash()"
    />
  </div>
</template>
