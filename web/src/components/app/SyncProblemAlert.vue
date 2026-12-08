<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSyncStore, type SyncErrorReason } from '@/stores/sync'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'

/**
 * What to do about a sync error: sign in again after an expired session or
 * when another account signed in in this browser (the outbox is kept), or
 * retry after a server or local storage error.
 */
const emit = defineEmits<{ reconnect: [] }>()
const { t } = useI18n()
const sync = useSyncStore()

const reconnect = { action: 'sync.indicator.reconnect', run: () => emit('reconnect') }
const retry = { action: 'sync.indicator.retry', run: () => sync.syncNow() }
const problems: Record<SyncErrorReason, { message: string; action: string; run: () => unknown }> = {
  auth: { message: 'sync.indicator.authExpired', ...reconnect },
  account: { message: 'sync.indicator.otherAccount', ...reconnect },
  server: { message: 'sync.indicator.serverError', ...retry },
  local: { message: 'sync.indicator.localError', ...retry },
}

const problem = computed(() => (sync.errorReason ? problems[sync.errorReason] : null))
</script>

<template>
  <BaseAlert v-if="problem" tone="error">
    <div class="flex flex-wrap items-center gap-3" data-testid="sync-problem">
      <span>{{ t(problem.message) }}</span>
      <BaseButton variant="secondary" @click="problem.run()">{{ t(problem.action) }}</BaseButton>
    </div>
  </BaseAlert>
</template>
