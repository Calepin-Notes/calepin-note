<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import BaseSection from '@/components/base/BaseSection.vue'
import EditorLinkOptions from '@/components/editor/EditorLinkOptions.vue'

/** « Liens »: the link options of the editor (SPEC §8.2), both kept on this device. */
const { t } = useI18n()
</script>

<template>
  <BaseSection
    :title="t('settings.links.title')"
    :description="t('settings.links.description')"
    data-testid="links-section"
  >
    <EditorLinkOptions />
  </BaseSection>
</template>
