<script setup lang="ts">
import { useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { locales, isLocale, setLocale } from '@/i18n'

const { t, locale } = useI18n()
const id = useId()

function onChange(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (isLocale(value)) {
    setLocale(value)
  }
}
</script>

<template>
  <div class="flex items-center gap-2 text-sm">
    <label :for="id" class="text-cocoa-soft">{{ t('common.language') }}</label>
    <select
      :id="id"
      :value="locale"
      class="min-h-7 pointer-coarse:min-h-11 rounded-control border border-outline bg-white px-2 text-cocoa"
      @change="onChange"
    >
      <option v-for="code in locales" :key="code" :value="code">
        {{ t(`common.languages.${code}`) }}
      </option>
    </select>
  </div>
</template>
