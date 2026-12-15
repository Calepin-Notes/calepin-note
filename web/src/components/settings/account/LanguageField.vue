<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { isLocale, locales, setLocale } from '@/i18n'
import BaseSelect from '@/components/base/BaseSelect.vue'

/**
 * Interface language of the account. Switching it applies at once; the
 * auth store records it on the account (every device, and the e-mails).
 */
const { t, locale } = useI18n()
const options = computed(() => locales.map((code) => ({ value: code, label: t(`common.languages.${code}`) })))
const value = computed({
  get: () => locale.value,
  set: (next: string) => {
    if (isLocale(next)) setLocale(next)
  },
})
</script>

<template>
  <div class="flex flex-col gap-1" data-testid="account-language">
    <BaseSelect v-model="value" :label="t('settings.account.language.label')" :options="options" />
    <p class="text-xs text-cocoa-soft">{{ t('settings.account.language.help') }}</p>
  </div>
</template>
