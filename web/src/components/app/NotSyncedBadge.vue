<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CloudOff } from 'lucide-vue-next'
import BaseBadge from '@/components/base/BaseBadge.vue'

/**
 * « Not synced » mark of a note, notebook or tag the server refused, kept
 * on this device only (issue #15): an icon and words, never a color alone.
 */
interface Props {
  /** A sidebar row has no room for the words: the icon alone, the words for screen readers and on hover. */
  iconOnly?: boolean
}

const props = withDefaults(defineProps<Props>(), { iconOnly: false })
const { t } = useI18n()
</script>

<template>
  <span
    v-if="props.iconOnly"
    class="inline-flex shrink-0 text-warning"
    :title="t('sync.failures.badge')"
    data-testid="not-synced-badge"
  >
    <CloudOff class="size-3.5" aria-hidden="true" />
    <span class="sr-only">{{ t('sync.failures.badge') }}</span>
  </span>
  <BaseBadge v-else tone="warning" :icon="CloudOff" data-testid="not-synced-badge">
    {{ t('sync.failures.badge') }}
  </BaseBadge>
</template>
