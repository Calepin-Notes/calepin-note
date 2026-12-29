<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import LegalLinks from '@/components/legal/LegalLinks.vue'
import BaseSection from '@/components/base/BaseSection.vue'

/** « Informations légales » (SPEC §9): links to the terms, privacy policy and legal notice. */
const { t } = useI18n()
</script>

<template>
  <BaseSection :title="t('legal.settings.title')" :description="t('legal.settings.description')">
    <LegalLinks align="start" data-testid="settings-legal-links" />
  </BaseSection>
</template>
