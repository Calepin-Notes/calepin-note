<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import ThemePicker from '@/components/theme/ThemePicker.vue'
import BaseSection from '@/components/base/BaseSection.vue'

/**
 * « Apparence » (SPEC §8.9, §8 bis): the color theme, kept on the account,
 * shown light or dark or following the system, a choice of this device.
 */
const { t } = useI18n()
</script>

<template>
  <BaseSection
    :title="t('settings.appearance.title')"
    :description="t('settings.appearance.description')"
    data-testid="appearance-section"
  >
    <ThemePicker />
  </BaseSection>
</template>
