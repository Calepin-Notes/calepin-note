<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import BaseNotice from '@/components/base/BaseNotice.vue'

/**
 * A short message of a desktop app's plugin (`api.ui.notify`), or the news
 * that one of its actions failed (#211). Plain text, never HTML; above the
 * copy notice so both can show.
 */
const { t } = useI18n()
const plugins = usePluginRegistryStore()

const text = computed(() => {
  const notice = plugins.notice
  if (!notice) return ''
  if (notice.kind === 'failed') return t('plugins.notice.failed', { name: notice.plugin })
  return t('plugins.notice.message', { name: notice.plugin, text: notice.text })
})
</script>

<template>
  <BaseNotice :text="text" level="middle" data-testid="plugin-notice" />
</template>
