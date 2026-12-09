<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { themePreferences, type ThemePreference } from '@/helpers/theme'
import { useTheme } from '@/composables/useTheme'
import BaseRadioGroup from '@/components/base/BaseRadioGroup.vue'
import SettingsSection from './SettingsSection.vue'

/**
 * « Apparence » (SPEC §8.9): light or dark theme, or follow the system.
 * Kept on this device.
 */
const { t } = useI18n()
const { preference, setPreference } = useTheme()

const options = computed(() =>
  themePreferences.map((value) => ({ value, label: t(`settings.appearance.themes.${value}`) }))
)
</script>

<template>
  <SettingsSection
    :title="t('settings.appearance.title')"
    :description="t('settings.appearance.description')"
    data-testid="appearance-section"
  >
    <BaseRadioGroup
      :model-value="preference"
      :legend="t('settings.appearance.theme')"
      :options="options"
      @update:model-value="setPreference($event as ThemePreference)"
    />
  </SettingsSection>
</template>
