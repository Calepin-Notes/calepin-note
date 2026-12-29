<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Link } from 'lucide-vue-next'

/** « Shared » pill of a note that has an active public link (SPEC §8.8): icon and text, not color alone. */
const { t } = useI18n()
</script>

<template>
  <span
    class="inline-flex items-center gap-1 rounded-pill bg-surface-muted px-1.5 font-mono text-xs text-ink"
    data-testid="shared-badge"
  >
    <Link class="size-3" aria-hidden="true" />
    {{ t('share.badge') }}
  </span>
</template>
