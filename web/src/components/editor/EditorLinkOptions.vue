<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { brand } from '@calepin/shared/brand'
import { useEditorStore } from '@/stores/editor'
import BaseToggle from '@/components/base/BaseToggle.vue'

/**
 * What this device does with links (SPEC §8.2): whether pasted web addresses
 * get the title of their page and whether GitHub links show the code they
 * point to. Shown by the editor's display options and by the settings.
 */
const { t } = useI18n()
const editor = useEditorStore()
</script>

<template>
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
</template>
