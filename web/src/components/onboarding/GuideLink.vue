<script setup lang="ts">
import { ExternalLink } from 'lucide-vue-next'
import { guideRoute } from '@/onboarding/guides'

/**
 * Link to the guide of the Help page, opened in a new tab so that the
 * assistant it is read from stays open (the exception to in-app
 * navigation that `local-first-data-access` allows).
 */
</script>

<template>
  <RouterLink
    :to="guideRoute"
    target="_blank"
    rel="noopener"
    class="inline-flex items-center gap-1 font-semibold text-coral-deep underline underline-offset-2"
    data-testid="guide-link"
  >
    <slot />
    <ExternalLink class="size-3.5" aria-hidden="true" />
  </RouterLink>
</template>
