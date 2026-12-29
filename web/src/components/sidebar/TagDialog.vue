<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { pastelTokens, type PastelToken } from '@calepin/shared/brand'
import { useTagsStore } from '@/stores/tags'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import BaseRadioGroup from '@/components/base/BaseRadioGroup.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import PastelTile from '@/components/base/PastelTile.vue'
import { fieldLimits } from '@/helpers/field_limits'
import { isPastel } from '@/helpers/pastel'

interface Props {
  tagId: string | null
}

const props = defineProps<Props>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const tags = useTagsStore()
const name = ref('')
const color = ref<PastelToken>('mint')
const tag = computed(() => (props.tagId ? tags.byId.get(props.tagId) : undefined))
/** The tag as it is, whatever is being typed: what a deletion names. */
const storedName = computed(() => tag.value?.name ?? '')
const error = ref<string | null>(null)
const confirmingDelete = ref(false)
const colorOptions = computed(() =>
  pastelTokens.map((value) => ({ value, label: t(`notes.tag.colors.${value}`) }))
)

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    const storedColor = tag.value?.color
    name.value = storedName.value
    color.value = isPastel(storedColor) ? storedColor : 'mint'
    error.value = null
    confirmingDelete.value = false
  },
  { immediate: true }
)

async function save() {
  if (!props.tagId) return
  if (!(await tags.edit(props.tagId, { name: name.value, color: color.value }))) {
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
    <BaseRadioGroup v-model="color" :legend="t('notes.tag.color')" :options="colorOptions">
      <template #icon="{ option }"><PastelTile :color="option.value" size="dot" /></template>
    </BaseRadioGroup>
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
