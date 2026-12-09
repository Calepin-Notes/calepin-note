<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'
import { allowsNewNotes, sortModes } from '@/helpers/note_filters'
import { useViewTitle } from '@/composables/useViewTitle'
import { useNavigationStore } from '@/stores/navigation'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import NoteSearchField from './NoteSearchField.vue'

const emit = defineEmits<{ create: []; emptyTrash: [] }>()
const { t } = useI18n()
const navigation = useNavigationStore()
const title = useViewTitle()

const inTrash = computed(() => navigation.view.kind === 'trash')
const canCreate = computed(() => allowsNewNotes(navigation.view))
const sortOptions = computed(() =>
  sortModes.map((mode) => ({ value: mode, label: t(`notes.list.sortModes.${mode}`) }))
)
const count = computed(() => navigation.visibleNotes.length)
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex items-start gap-2">
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-xl font-extrabold" data-testid="list-title">{{ title }}</h2>
        <p class="font-mono text-xs text-cocoa-soft" data-testid="list-count">
          {{ t('notes.list.count', count) }}
        </p>
      </div>
      <BaseButton v-if="canCreate" @click="emit('create')">
        <Plus class="size-4" aria-hidden="true" />
        {{ t('notes.list.newNote') }}
      </BaseButton>
      <BaseButton v-else-if="inTrash && count > 0" variant="secondary" @click="emit('emptyTrash')">
        {{ t('notes.list.emptyTrashAction') }}
      </BaseButton>
    </div>
    <NoteSearchField />
    <BaseSelect
      v-model="navigation.sortMode"
      :label="t('notes.list.sort')"
      :options="sortOptions"
      hide-label
    />
  </div>
</template>
