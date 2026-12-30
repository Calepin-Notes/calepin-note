<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { readingWidths, wrapModes, type ReadingWidth, type WrapMode } from '@/helpers/editor_preferences'
import { useEditorStore } from '@/stores/editor'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseToggle from '@/components/base/BaseToggle.vue'
import EditorLinkOptions from './EditorLinkOptions.vue'

/**
 * Fields of the editor's options (SPEC §8.2): line numbers, reading width, line
 * wrapping and what is done with links.
 */
const { t } = useI18n()
const editor = useEditorStore()

const widthOptions = computed(() =>
  readingWidths.map((value) => ({ value, label: t(`editor.options.widths.${value}`) }))
)
const wrapOptions = computed(() =>
  wrapModes.map((value) => ({ value, label: t(`editor.options.wraps.${value}`) }))
)
</script>

<template>
  <BaseToggle
    :model-value="editor.preferences.lineNumbers"
    :label="t('editor.options.lineNumbers')"
    @update:model-value="editor.setPreference('lineNumbers', $event)"
  />
  <BaseSelect
    :model-value="editor.preferences.readingWidth"
    :label="t('editor.options.readingWidth')"
    :options="widthOptions"
    @update:model-value="editor.setPreference('readingWidth', $event as ReadingWidth)"
  />
  <BaseSelect
    :model-value="editor.preferences.wrap"
    :label="t('editor.options.wrap')"
    :options="wrapOptions"
    @update:model-value="editor.setPreference('wrap', $event as WrapMode)"
  />
  <EditorLinkOptions />
</template>
