<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { notebookOptions } from '@/helpers/notebook_tree'
import { useNotebooksStore } from '@/stores/notebooks'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import BaseSearchSelect from '@/components/base/BaseSearchSelect.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import { fieldLimits } from '@/helpers/field_limits'
import NotebookIconPicker from './NotebookIconPicker.vue'

interface Props {
  /** Notebook being edited; null to create one under `parentId`. */
  notebookId: string | null
  parentId?: string | null
}

const props = withDefaults(defineProps<Props>(), { parentId: null })
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [id: string] }>()
const { t } = useI18n()
const notebooks = useNotebooksStore()
const TOP_LEVEL = ''

const name = ref('')
const parent = ref(TOP_LEVEL)
const icon = ref('book')
const editing = computed(() => (props.notebookId ? notebooks.byId.get(props.notebookId) : undefined))
const parentChoices = computed(() => [
  { value: TOP_LEVEL, label: t('notes.notebook.topLevel') },
  ...notebookOptions(notebooks.all, props.notebookId),
])

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    name.value = editing.value?.name ?? ''
    parent.value = (editing.value ? editing.value.parent_id : props.parentId) ?? TOP_LEVEL
    icon.value = editing.value?.icon ?? 'book'
  },
  { immediate: true }
)

async function save() {
  if (!name.value.trim()) return
  const parentId = parent.value || null
  if (editing.value) {
    await notebooks.update(editing.value.id, { name: name.value, icon: icon.value, parentId })
    emit('saved', editing.value.id)
  } else {
    emit('saved', (await notebooks.create({ name: name.value, parentId, icon: icon.value })).id)
  }
  open.value = false
}
</script>

<template>
  <BaseDialog
    v-model:open="open"
    :title="editing ? t('notes.notebook.editTitle') : t('notes.notebook.createTitle')"
  >
    <BaseTextField
      v-model="name"
      :label="t('notes.notebook.name')"
      :maxlength="fieldLimits.notebookName"
      required
    />
    <BaseSearchSelect v-model="parent" :label="t('notes.notebook.parent')" :options="parentChoices" />
    <NotebookIconPicker v-model="icon" />
    <template #actions>
      <BaseButton variant="secondary" @click="open = false">{{ t('notes.confirm.cancel') }}</BaseButton>
      <BaseButton type="submit" :disabled="!name.trim()" @click="save">
        {{ editing ? t('notes.confirm.save') : t('notes.confirm.create') }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>
