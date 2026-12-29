<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { focusMainContent, mainContentId } from '@/helpers/skip_link'

/**
 * "Skip to content" (WCAG 2.4.1): hidden until focused, first stop of the
 * page; moves the focus to the main content without touching the URL (the
 * phone stack lives in the query, the router in the history).
 */
const { t } = useI18n()

function skip(event: MouseEvent): void {
  if (focusMainContent()) event.preventDefault()
}
</script>

<template>
  <a
    :href="`#${mainContentId}`"
    class="sr-only z-50 rounded-control bg-accent-strong px-3 py-2 text-sm font-semibold text-page focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
    data-testid="skip-link"
    @click="skip"
  >
    {{ t('common.skipToContent') }}
  </a>
</template>
