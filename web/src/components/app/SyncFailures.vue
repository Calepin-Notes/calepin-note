<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useSyncStore } from '@/stores/sync'
import SyncIssues from './SyncIssues.vue'

/**
 * Entities the server refused, kept on this device only
 * (docs/sync-protocol.md "Résultats de poussée"): a button with their
 * count opens the list (kind and name, never content).
 */
interface Props {
  /** See `SyncIssues`. */
  inline?: boolean
}

const props = withDefaults(defineProps<Props>(), { inline: false })
const { t } = useI18n()
const sync = useSyncStore()
</script>

<template>
  <SyncIssues
    v-if="sync.failures.length > 0"
    :inline="props.inline"
    :label="t('sync.failures.count', sync.failures.length)"
    data-testid="sync-failures"
  >
    <p class="text-cocoa-soft">{{ t('sync.failures.explanation') }}</p>
    <!-- Focusable: a long list scrolls, with the keyboard too. -->
    <ul
      class="flex max-h-60 flex-col gap-1 overflow-y-auto"
      tabindex="0"
      :aria-label="t('sync.failures.count', sync.failures.length)"
    >
      <li v-for="item in sync.failures" :key="`${item.entity}:${item.id}`" data-testid="sync-failure">
        <span class="font-semibold">{{ t(`sync.failures.kinds.${item.entity}`) }}</span>
        {{ item.name || t('notes.list.untitled') }}
      </li>
    </ul>
  </SyncIssues>
</template>
