<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePluginRegistryStore } from '@/stores/plugin_registry'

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
  <!-- Always rendered: a live region must exist before its text changes. -->
  <p
    role="status"
    class="pointer-events-none fixed bottom-14 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-control px-3 py-1 text-ui shadow-float"
    :class="text ? 'bg-cocoa text-cream' : 'sr-only'"
    data-testid="plugin-notice"
  >
    {{ text }}
  </p>
</template>
