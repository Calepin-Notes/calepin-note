<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { noteStatuses, type NoteStatus } from '@calepin/shared'
import { notebookOptions } from '@/helpers/notebook_tree'
import { focusMainIfLost } from '@/helpers/skip_link'
import { useNoteActions } from '@/composables/useNoteActions'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { useNotesStore } from '@/stores/notes'
import { useTagsStore } from '@/stores/tags'
import { useTrashStore } from '@/stores/trash'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseSearchSelect from '@/components/base/BaseSearchSelect.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'

const { t } = useI18n()
const navigation = useNavigationStore()
const notebooks = useNotebooksStore()
const notes = useNotesStore()
const tags = useTagsStore()
const trash = useTrashStore()
const { restoreNotes } = useNoteActions()

const ids = computed(() => [...navigation.checkedIds])
const inTrash = computed(() => navigation.view.kind === 'trash')
const moveTarget = ref('')
const statusTarget = ref('')
const tagName = ref('')
const confirmDelete = ref(false)
/** Names the note when only one is checked. */
const firstTitle = computed(
  () => notes.byId.get(ids.value[0] ?? '')?.title.trim() || t('notes.list.untitled')
)

const moveOptions = computed(() => notebookOptions(notebooks.all))
const statusOptions = computed(() =>
  noteStatuses.map((status) => ({ value: status, label: t(`notes.status.${status}`) }))
)

async function move(notebookId: string) {
  if (notebookId) await notes.moveTo(ids.value, notebookId)
  moveTarget.value = ''
}

async function setStatus(status: string) {
  if (status) await notes.setStatus(ids.value, status as NoteStatus)
  statusTarget.value = ''
}

async function moveToTrash() {
  await trash.trash(ids.value)
  await nextTick()
  focusMainIfLost()
}

async function addTag() {
  await tags.addToNotes(ids.value, tagName.value)
  tagName.value = ''
}
</script>

<template>
  <section
    :aria-label="t('notes.bulk.label')"
    class="flex min-h-0 flex-col gap-2 overflow-y-auto rounded-control bg-surface-muted p-2"
    data-testid="bulk-bar"
  >
    <div class="flex items-center justify-between gap-2">
      <p class="font-mono text-xs font-medium">{{ t('notes.bulk.selected', ids.length) }}</p>
      <button
        type="button"
        class="min-h-7 pointer-coarse:min-h-11 text-xs text-ink-soft underline"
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
    <div v-else class="flex flex-col gap-2 max-md:grid max-md:grid-cols-2">
      <BaseSearchSelect
        :model-value="moveTarget"
        :label="t('notes.bulk.moveTo')"
        :options="moveOptions"
        placeholder="—"
        @update:model-value="move"
      />
      <BaseSelect
        :model-value="statusTarget"
        :label="t('notes.bulk.setStatus')"
        :options="statusOptions"
        placeholder="—"
        @update:model-value="setStatus"
      />
      <form class="flex flex-wrap items-end gap-2 max-md:col-span-2" @submit.prevent="addTag">
        <BaseTextField v-model="tagName" class="min-w-0 flex-1" :label="t('notes.bulk.addTag')" />
        <BaseButton type="submit" variant="secondary">{{ t('notes.bulk.apply') }}</BaseButton>
      </form>
      <BaseButton variant="secondary" class="max-md:col-span-2" @click="moveToTrash">{{
        t('notes.bulk.trash')
      }}</BaseButton>
    </div>
    <ConfirmDialog
      v-model:open="confirmDelete"
      danger
      :title="t('notes.confirm.deleteForeverTitle')"
      :body="t('notes.confirm.deleteForeverBody', { title: firstTitle }, ids.length)"
      :confirm-label="t('notes.confirm.deleteForever')"
      :cancel-label="t('notes.confirm.cancel')"
      @confirm="notes.deleteForever(ids)"
    />
  </section>
</template>
