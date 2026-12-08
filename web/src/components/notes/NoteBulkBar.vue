<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { noteStatuses, type NoteStatus } from '@calepin/shared'
import { notebookOptions } from '@/helpers/notebook_tree'
import { useNoteActions } from '@/composables/useNoteActions'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'

const { t } = useI18n()
const navigation = useNavigationStore()
const notebooks = useNotebooksStore()
const notes = useNotesStore()
const tags = useTagsStore()
const { restoreNotes } = useNoteActions()

const ids = computed(() => [...navigation.checkedIds])
const inTrash = computed(() => navigation.view.kind === 'trash')
const moveTarget = ref('')
const statusTarget = ref('')
const tagName = ref('')
const confirmDelete = ref(false)
// The selects are actions, not values: re-mounting them after each choice
// shows the placeholder again, so the same choice can be applied twice.
const resetKey = ref(0)

const moveOptions = computed(() => notebookOptions(notebooks.all))
const statusOptions = computed(() =>
  noteStatuses.map((status) => ({ value: status, label: t(`notes.status.${status}`) }))
)

async function move(notebookId: string) {
  if (notebookId) await notes.moveTo(ids.value, notebookId)
  moveTarget.value = ''
  resetKey.value++
}

async function setStatus(status: string) {
  if (status) await notes.setStatus(ids.value, status as NoteStatus)
  statusTarget.value = ''
  resetKey.value++
}

async function addTag() {
  await tags.addToNotes(ids.value, tagName.value)
  tagName.value = ''
}
</script>

<template>
  <section
    :aria-label="t('notes.bulk.label')"
    class="flex min-h-0 flex-col gap-2 overflow-y-auto rounded-control bg-butter p-3"
    data-testid="bulk-bar"
  >
    <div class="flex items-center justify-between gap-2">
      <p class="font-mono text-xs font-medium">{{ t('notes.bulk.selected', ids.length) }}</p>
      <button
        type="button"
        class="min-h-11 text-sm text-cocoa-soft underline"
        @click="navigation.setAllChecked(false)"
      >
        {{ t('notes.bulk.clear') }}
      </button>
    </div>
    <template v-if="inTrash">
      <div class="flex flex-wrap gap-2">
        <BaseButton variant="secondary" @click="restoreNotes(ids)">{{ t('notes.bulk.restore') }}</BaseButton>
        <BaseButton variant="secondary" @click="confirmDelete = true">{{
          t('notes.bulk.deleteForever')
        }}</BaseButton>
      </div>
    </template>
    <template v-else>
      <BaseSelect
        :key="`move-${resetKey}`"
        :model-value="moveTarget"
        :label="t('notes.bulk.moveTo')"
        :options="moveOptions"
        placeholder="—"
        @update:model-value="move"
      />
      <BaseSelect
        :key="`status-${resetKey}`"
        :model-value="statusTarget"
        :label="t('notes.bulk.setStatus')"
        :options="statusOptions"
        placeholder="—"
        @update:model-value="setStatus"
      />
      <form class="flex flex-wrap items-end gap-2" @submit.prevent="addTag">
        <BaseTextField v-model="tagName" class="flex-1" :label="t('notes.bulk.addTag')" />
        <BaseButton type="submit" variant="secondary">{{ t('notes.bulk.apply') }}</BaseButton>
      </form>
      <BaseButton variant="secondary" @click="notes.trash(ids)">{{ t('notes.bulk.trash') }}</BaseButton>
    </template>
    <ConfirmDialog
      v-model:open="confirmDelete"
      :title="t('notes.confirm.deleteForeverTitle')"
      :body="t('notes.confirm.deleteForeverBody', ids.length)"
      :confirm-label="t('notes.confirm.deleteForever')"
      :cancel-label="t('notes.confirm.cancel')"
      @confirm="notes.deleteForever(ids)"
    />
  </section>
</template>
