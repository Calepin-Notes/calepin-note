<script setup lang="ts">
import { ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { CircleAlert } from 'lucide-vue-next'
import { useSyncStore } from '@/stores/sync'

/**
 * Entities the server refused, kept on this device only
 * (docs/sync-protocol.md "Résultats de poussée"): a button with their
 * count opens the list (kind and name, never content).
 */
const { t } = useI18n()
const sync = useSyncStore()
const open = ref(false)
const listId = useId()
</script>

<template>
  <div v-if="sync.failures.length > 0" class="relative" data-testid="sync-failures">
    <button
      type="button"
      class="inline-flex min-h-7 pointer-coarse:min-h-11 items-center gap-2 rounded-control bg-sun px-3 text-ui font-semibold text-cocoa transition-colors hover:bg-sun/70"
      :aria-expanded="open"
      :aria-controls="listId"
      @click="open = !open"
    >
      <CircleAlert class="size-4 text-coral-deep" aria-hidden="true" />
      {{ t('sync.failures.count', sync.failures.length) }}
    </button>
    <div
      v-show="open"
      :id="listId"
      class="absolute right-0 z-20 mt-1 flex w-72 flex-col gap-2 rounded-control border border-outline bg-white p-3 text-ui shadow-float"
    >
      <p class="text-cocoa-soft">{{ t('sync.failures.explanation') }}</p>
      <ul class="flex flex-col gap-1">
        <li v-for="item in sync.failures" :key="`${item.entity}:${item.id}`" data-testid="sync-failure">
          <span class="font-semibold">{{ t(`sync.failures.kinds.${item.entity}`) }}</span>
          {{ item.name || t('notes.list.untitled') }}
        </li>
      </ul>
    </div>
  </div>
</template>
