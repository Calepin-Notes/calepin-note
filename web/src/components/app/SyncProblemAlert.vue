<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'
import { focusMainContent } from '@/helpers/skip_link'
import { useSyncStore, type SyncErrorReason } from '@/stores/sync'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * What to do about a sync error: sign in again after an expired session or
 * when another account signed in in this browser (the outbox is kept), or
 * retry after a server or local storage error.
 *
 * A card over the page, never in its flow: the text being typed must not
 * move when it comes and goes. It sits above the notices of the bottom edge
 * and the phone's "New note" button. A retry also is in the sync indicator,
 * so that card can be hidden; signing in again is only here, so it stays.
 */
const emit = defineEmits<{ reconnect: [] }>()
const { t } = useI18n()
const sync = useSyncStore()

const reconnect = { action: 'sync.indicator.reconnect', run: () => emit('reconnect') }
const retry = { action: 'sync.indicator.retry', run: () => sync.syncNow(), hideable: true }
interface Problem {
  message: string
  action: string
  run: () => unknown
  hideable?: boolean
}
const problems: Record<SyncErrorReason, Problem> = {
  auth: { message: 'sync.indicator.authExpired', ...reconnect },
  account: { message: 'sync.indicator.otherAccount', ...reconnect },
  server: { message: 'sync.indicator.serverError', ...retry },
  local: { message: 'sync.indicator.localError', ...retry },
}

const problem = computed(() => (sync.errorReason ? problems[sync.errorReason] : null))

/** Hidden until sync works again or fails for another reason. */
const hidden = ref(false)
watch(
  () => sync.errorReason,
  () => (hidden.value = false)
)

/** The button used leaves the page with the card: the focus goes to the notes, not nowhere. */
async function hide(): Promise<void> {
  hidden.value = true
  await nextTick()
  focusMainContent()
}
</script>

<template>
  <!-- The alert's tint is translucent: the card gives it an opaque ground. -->
  <div
    v-if="problem && !hidden"
    class="fixed right-4 bottom-36 left-4 z-40 rounded-control bg-cream shadow-float md:left-auto md:max-w-sm lg:bottom-28"
  >
    <BaseAlert tone="error">
      <div class="flex items-start gap-2" data-testid="sync-problem">
        <div class="flex min-w-0 flex-1 flex-col items-start gap-2">
          <span>{{ t(problem.message) }}</span>
          <BaseButton variant="secondary" @click="problem.run()">{{ t(problem.action) }}</BaseButton>
        </div>
        <BaseIconButton v-if="problem.hideable" :label="t('sync.indicator.hideProblem')" @click="hide">
          <X class="size-4" aria-hidden="true" />
        </BaseIconButton>
      </div>
    </BaseAlert>
  </div>
</template>
