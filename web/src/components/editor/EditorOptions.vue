<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Settings2 } from 'lucide-vue-next'
import BasePopover from '@/components/base/BasePopover.vue'
import EditorOptionsFields from './EditorOptionsFields.vue'

/** Button of the editor's options (SPEC §8.2); a phone opens them from the actions menu. */
const { t } = useI18n()
</script>

<template>
  <BasePopover :label="t('editor.options.label')">
    <template #icon><Settings2 class="size-4" aria-hidden="true" /></template>
    <EditorOptionsFields />
  </BasePopover>
</template>
