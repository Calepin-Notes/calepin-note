<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { LayoutTemplate } from 'lucide-vue-next'
import { useTemplatesStore } from '@/stores/templates'
import BaseButton from '@/components/base/BaseButton.vue'

/**
 * Shown on an empty note (SPEC §8.6): opens the template picker to fill it.
 */
interface Props {
  noteId: string
}

const props = defineProps<Props>()
const { t } = useI18n()
const templates = useTemplatesStore()
</script>

<template>
  <div>
    <BaseButton
      variant="secondary"
      data-testid="empty-note-template"
      @click="templates.openPicker(props.noteId)"
    >
      <LayoutTemplate class="size-4" aria-hidden="true" />
      {{ t('templates.emptyNote') }}
    </BaseButton>
  </div>
</template>
