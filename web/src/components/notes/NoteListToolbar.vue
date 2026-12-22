<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { SquarePen } from 'lucide-vue-next'
import { allowsNewNotes } from '@/helpers/note_filters'
import { useScreen } from '@/composables/useScreen'
import { useViewTitle } from '@/composables/useViewTitle'
import { useNavigationStore } from '@/stores/navigation'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import NoteSearchField from './NoteSearchField.vue'
import NoteSortMenu from './NoteSortMenu.vue'
import NewNoteMenu from '@/components/templates/NewNoteMenu.vue'

const emit = defineEmits<{ create: []; emptyTrash: [] }>()
const { t } = useI18n()
const navigation = useNavigationStore()
const title = useViewTitle()
/** A phone creates notes from the floating button: only the templates stay here. */
const { isPhone } = useScreen()

const inTrash = computed(() => navigation.view.kind === 'trash')
const canCreate = computed(() => allowsNewNotes(navigation.view))
const count = computed(() => navigation.visibleNotes.length)
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex items-center gap-2">
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-base font-semibold" data-testid="list-title">{{ title }}</h2>
        <p class="text-xs text-cocoa-soft" data-testid="list-count">
          {{ t('notes.list.count', count) }}
        </p>
      </div>
      <div v-if="canCreate" class="flex items-center" :data-tour="isPhone ? undefined : 'new-note'">
        <BaseIconButton
          v-if="!isPhone"
          :label="t('notes.list.newNote')"
          data-testid="new-note"
          @click="emit('create')"
        >
          <SquarePen class="size-4" aria-hidden="true" />
        </BaseIconButton>
        <NewNoteMenu />
      </div>
      <BaseButton
        v-else-if="inTrash && count > 0"
        variant="secondary"
        data-testid="list-action"
        @click="emit('emptyTrash')"
      >
        {{ t('notes.list.emptyTrashAction') }}
      </BaseButton>
    </div>
    <NoteSearchField />
    <NoteSortMenu v-model="navigation.sortMode" />
  </div>
</template>
