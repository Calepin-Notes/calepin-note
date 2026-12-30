<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ListChecks, SquarePen } from 'lucide-vue-next'
import { allowsNewNotes } from '@/helpers/note_filters'
import { useScreen } from '@/composables/useScreen'
import { useViewTitle } from '@/composables/useViewTitle'
import { useNavigationStore } from '@/stores/navigation'
import { useSearchStore } from '@/stores/search'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import NoteSearchField from './NoteSearchField.vue'
import NoteSortMenu from './NoteSortMenu.vue'
import NewNoteMenu from '@/components/templates/NewNoteMenu.vue'

/**
 * Top of the note list: the view's title, "New note" and its templates, the
 * search and the sort. Slot `start`: the buttons placed first (what the
 * column to the left needs, or the phone's back button).
 */
const emit = defineEmits<{ create: []; emptyTrash: [] }>()
const { t } = useI18n()
const navigation = useNavigationStore()
const search = useSearchStore()
const title = useViewTitle()
/** A phone creates notes from the floating button, and one row holds the rest: only the templates stay here. */
const { isPhone } = useScreen()

const inTrash = computed(() => navigation.view.kind === 'trash')
const canCreate = computed(() => allowsNewNotes(navigation.view))
/** Phone: the way into the selection mode, whose « Done » replaces the other actions. */
const selecting = computed(() => isPhone.value && navigation.selecting)
const count = computed(() => navigation.visibleNotes.length)
</script>

<template>
  <div class="flex flex-col gap-2 md:gap-1">
    <!--
      Computer and tablet: the column's buttons and "New note" share a row; it wraps in a narrow list.
      The button waits for the notebooks to be read from the device: a click would do nothing.
    -->
    <div v-if="!isPhone" class="-mx-1 flex flex-wrap items-center gap-1" data-testid="list-header">
      <slot name="start" />
      <div v-if="canCreate" class="ml-auto flex items-center gap-px" data-tour="new-note">
        <BaseButton
          class="rounded-r-none focus-visible:relative focus-visible:z-10"
          :disabled="!navigation.newNoteNotebook"
          data-testid="new-note"
          @click="emit('create')"
        >
          <SquarePen class="size-4" aria-hidden="true" />
          {{ t('notes.list.newNote') }}
        </BaseButton>
        <NewNoteMenu />
      </div>
    </div>
    <div class="flex items-center gap-2 max-md:gap-0">
      <slot v-if="isPhone" name="start" />
      <div class="min-w-0 flex-1">
        <!-- Alone on a phone, the list gives its title to the page. -->
        <component :is="isPhone ? 'h1' : 'h2'" class="text-title-section truncate" data-testid="list-title">{{
          title
        }}</component>
        <p class="text-xs text-ink-soft" data-testid="list-count">
          {{ t('notes.list.count', count) }}
        </p>
      </div>
      <BaseButton
        v-if="selecting"
        variant="secondary"
        data-testid="selection-done"
        @click="navigation.setSelecting(false)"
      >
        {{ t('notes.list.selectionDone') }}
      </BaseButton>
      <NewNoteMenu v-else-if="canCreate && isPhone" />
      <BaseButton
        v-else-if="inTrash && count > 0"
        variant="secondary"
        data-testid="list-action"
        @click="emit('emptyTrash')"
      >
        {{ t('notes.list.emptyTrashAction') }}
      </BaseButton>
      <BaseIconButton
        v-if="isPhone && !selecting && count > 0"
        :label="t('notes.list.startSelection')"
        @click="navigation.setSelecting(true)"
      >
        <ListChecks class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </div>
    <div class="flex flex-col gap-2 max-md:flex-row max-md:items-center max-md:gap-1">
      <NoteSearchField class="max-md:min-w-0 max-md:flex-1" />
      <NoteSortMenu v-model="navigation.listSort" :icon-only="isPhone" :relevance="search.rankable" />
    </div>
  </div>
</template>
