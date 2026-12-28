<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { locales, isLocale, setLocale } from '@/i18n'
import BaseSelect from './BaseSelect.vue'

const { t, locale } = useI18n()
const options = computed(() => locales.map((code) => ({ value: code, label: t(`common.languages.${code}`) })))

function choose(value: string) {
  if (isLocale(value)) {
    setLocale(value)
  }
}
</script>

<template>
  <div class="flex items-center gap-2 text-sm">
    <span class="text-cocoa-soft" aria-hidden="true">{{ t('common.language') }}</span>
    <BaseSelect
      :model-value="locale"
      :label="t('common.language')"
      :options="options"
      hide-label
      @update:model-value="choose"
    />
  </div>
</template>
