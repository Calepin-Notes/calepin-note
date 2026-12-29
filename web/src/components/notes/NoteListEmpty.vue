<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { SquarePen, Upload, X } from 'lucide-vue-next'
import { allowsNewNotes, type NoteView } from '@/helpers/note_filters'
import { settingsRoute } from '@/helpers/settings_tabs'
import { useNoteActions } from '@/composables/useNoteActions'
import { useNavigationStore } from '@/stores/navigation'
import { useSearchStore } from '@/stores/search'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseEmptyState from '@/components/base/BaseEmptyState.vue'

/**
 * A note list without notes: what the view holds, and how to fill it. A
 * search without results offers to clear it instead.
 */
const { t } = useI18n()
const navigation = useNavigationStore()
const search = useSearchStore()
const { createNote } = useNoteActions()

/** Text and hint of each view, under `notes.empty`. */
const keys: Record<NoteView['kind'], string> = {
  all: 'all',
  notebook: 'notebook',
  tag: 'tag',
  status: 'status',
  trash: 'trash',
  conflicts: 'conflicts',
}
const key = computed(() => keys[navigation.view.kind])
/** An import goes to a notebook, never to a tag nor a status. */
const offersImport = computed(() => navigation.view.kind === 'all' || navigation.view.kind === 'notebook')
</script>

<template>
  <p v-if="search.pending" class="text-cocoa-soft" data-testid="note-list-empty">
    {{ t('notes.search.searching') }}
  </p>
  <BaseEmptyState
    v-else-if="search.active"
    :text="t('notes.search.noResults', { query: search.query.trim() })"
    data-testid="note-list-empty"
  >
    <BaseButton variant="secondary" @click="search.clear()">
      <X class="size-4" aria-hidden="true" />
      {{ t('notes.empty.showAll') }}
    </BaseButton>
  </BaseEmptyState>
  <BaseEmptyState
    v-else
    :text="t(`notes.empty.${key}.text`)"
    :hint="t(`notes.empty.${key}.hint`)"
    data-testid="note-list-empty"
  >
    <template v-if="allowsNewNotes(navigation.view)" #default>
      <BaseButton :disabled="!navigation.newNoteNotebook" @click="createNote">
        <SquarePen class="size-4" aria-hidden="true" />
        {{ t('notes.empty.create') }}
      </BaseButton>
      <BaseButton v-if="offersImport" variant="secondary" :to="settingsRoute('notes')">
        <Upload class="size-4" aria-hidden="true" />
        {{ t('notes.empty.import') }}
      </BaseButton>
    </template>
  </BaseEmptyState>
</template>
