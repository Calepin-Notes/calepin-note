<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { themeFamilies, type ThemeFamily } from '@calepin/shared/brand'
import { themePreferences, type ThemePreference } from '@/helpers/theme'
import { useTheme } from '@/composables/useTheme'
import BaseRadioGroup from '@/components/base/BaseRadioGroup.vue'
import SettingsSection from './SettingsSection.vue'

/**
 * « Apparence » (SPEC §8.9, §8 bis): the color theme (Calepin or Graphite),
 * shown light or dark or following the system. Kept on this device.
 */
const { t } = useI18n()
const { preference, setPreference, family, setFamily } = useTheme()

const familyOptions = computed(() =>
  themeFamilies.map((value) => ({ value, label: t(`settings.appearance.families.${value}`) }))
)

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
      :model-value="family"
      :legend="t('settings.appearance.family')"
      :options="familyOptions"
      @update:model-value="setFamily($event as ThemeFamily)"
    />
    <BaseRadioGroup
      :model-value="preference"
      :legend="t('settings.appearance.theme')"
      :options="options"
      @update:model-value="setPreference($event as ThemePreference)"
    />
  </SettingsSection>
</template>
