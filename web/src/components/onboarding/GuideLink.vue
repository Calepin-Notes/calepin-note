<script setup lang="ts">
import { ExternalLink } from 'lucide-vue-next'
import { guideRouteOf, type GuideId } from '@/onboarding/guides'

interface Props {
  guide?: GuideId
}

/**
 * Link to a guide of the Help page ("Plan with your agent" by default),
 * opened in a new tab so that the assistant or the settings it is read from
 * stay open (the exception to in-app navigation that
 * `local-first-data-access` allows).
 */
const props = withDefaults(defineProps<Props>(), { guide: 'plan' })
</script>

<template>
  <RouterLink
    :to="guideRouteOf(props.guide)"
    target="_blank"
    rel="noopener"
    class="inline-flex items-center gap-1 font-semibold text-accent-strong underline underline-offset-2"
    data-testid="guide-link"
  >
    <slot />
    <ExternalLink class="size-3.5" aria-hidden="true" />
  </RouterLink>
</template>
