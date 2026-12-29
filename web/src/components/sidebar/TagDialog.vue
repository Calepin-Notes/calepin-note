<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useTagsStore } from '@/stores/tags'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import { fieldLimits } from '@/helpers/field_limits'

interface Props {
  tagId: string | null
}

const props = defineProps<Props>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const tags = useTagsStore()
const name = ref('')
/** The tag as it is, whatever is being typed: what a deletion names. */
const storedName = computed(() => (props.tagId ? tags.byId.get(props.tagId)?.name : '') ?? '')
const error = ref<string | null>(null)
const confirmingDelete = ref(false)

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    name.value = storedName.value
    error.value = null
    confirmingDelete.value = false
  },
  { immediate: true }
)

async function save() {
  if (!props.tagId) return
  if (!(await tags.rename(props.tagId, name.value))) {
    error.value = t('notes.tag.taken')
    return
  }
  open.value = false
}

async function remove() {
  if (props.tagId) await tags.remove(props.tagId)
  open.value = false
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('notes.tag.editTitle')">
    <BaseTextField
      v-model="name"
      :label="t('notes.tag.name')"
      :error="error"
      :maxlength="fieldLimits.tagName"
      required
    />
    <p v-if="confirmingDelete" role="alert" class="text-sm text-danger">
      {{ t('notes.tag.deleteBody', { name: storedName }) }}
    </p>
    <template #actions>
      <BaseButton v-if="!confirmingDelete" variant="secondary" @click="confirmingDelete = true">{{
        t('notes.tag.delete')
      }}</BaseButton>
      <BaseButton v-else variant="danger" @click="remove">{{ t('notes.confirm.delete') }}</BaseButton>
      <BaseButton variant="secondary" @click="open = false">{{ t('notes.confirm.cancel') }}</BaseButton>
      <BaseButton v-if="!confirmingDelete" type="submit" :disabled="!name.trim()" @click="save">{{
        t('notes.confirm.save')
      }}</BaseButton>
    </template>
  </BaseDialog>
</template>
