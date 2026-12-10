<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Settings2 } from 'lucide-vue-next'
import { brand } from '@calepin/shared/brand'
import { readingWidths, wrapModes, type ReadingWidth, type WrapMode } from '@/helpers/editor_preferences'
import { useEditorStore } from '@/stores/editor'
import BasePopover from '@/components/base/BasePopover.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseToggle from '@/components/base/BaseToggle.vue'

/**
 * Options of the editor (SPEC §8.2): line numbers, reading width, line
 * wrapping, whether pasted web addresses get the title of their page and
 * whether GitHub links show the code they point to.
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
  <BasePopover :label="t('editor.options.label')">
    <template #icon><Settings2 class="size-4" aria-hidden="true" /></template>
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
    <BaseToggle
      :model-value="editor.preferences.fetchUrlTitles"
      :label="t('editor.options.fetchUrlTitles')"
      :hint="t('editor.options.fetchUrlTitlesHint', { name: brand.name })"
      @update:model-value="editor.setPreference('fetchUrlTitles', $event)"
    />
    <BaseToggle
      :model-value="editor.preferences.githubSnippets"
      :label="t('editor.options.githubSnippets')"
      :hint="t('editor.options.githubSnippetsHint')"
      @update:model-value="editor.setPreference('githubSnippets', $event)"
    />
  </BasePopover>
</template>
