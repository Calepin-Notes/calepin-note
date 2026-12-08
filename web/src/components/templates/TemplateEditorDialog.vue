<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Template } from '@calepin/shared'
import { fieldLimits } from '@/helpers/field_limits'
import { useEditorStore } from '@/stores/editor'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import NoteEditor from '@/components/editor/NoteEditor.vue'

/**
 * Name and Markdown content of a template, edited with the note editor.
 * `template` null: a new template. Nothing is stored before « Save ».
 */
interface Props {
  template: Template | null
}

const props = defineProps<Props>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ save: [fields: { title: string; body: string }] }>()
const { t } = useI18n()
const editor = useEditorStore()
const title = ref('')
const body = ref('')

watch(
  open,
  (isOpen) => {
    if (!isOpen) return
    title.value = props.template?.title ?? ''
    body.value = props.template?.body ?? ''
  },
  { immediate: true }
)

const canSave = computed(() => title.value.trim() !== '')

function save(): void {
  if (!canSave.value) return
  emit('save', { title: title.value, body: body.value })
  open.value = false
}
</script>

<template>
  <BaseDialog
    v-model:open="open"
    :title="props.template ? t('templates.settings.editTitle') : t('templates.settings.newTitle')"
    size="wide"
  >
    <BaseTextField
      v-model="title"
      :label="t('templates.settings.name')"
      :maxlength="fieldLimits.title"
      required
    />
    <div class="flex flex-col gap-1.5">
      <span class="text-sm font-semibold">{{ t('templates.settings.body') }}</span>
      <div class="flex h-80 rounded-control border-2 border-outline bg-white p-2" data-testid="template-body">
        <NoteEditor
          :note-id="props.template?.id ?? 'new-template'"
          :body="body"
          :preferences="editor.preferences"
          @change="body = $event"
        />
      </div>
    </div>
    <template #actions>
      <BaseButton variant="secondary" @click="open = false">{{ t('templates.settings.cancel') }}</BaseButton>
      <BaseButton :disabled="!canSave" @click="save">{{ t('templates.settings.save') }}</BaseButton>
    </template>
  </BaseDialog>
</template>
