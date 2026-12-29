<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight, CircleAlert } from 'lucide-vue-next'

/**
 * Look of one short message, dark on every theme. An error has an icon and
 * may fold a technical detail. Slot `action`: `BaseNoticeButton`s. The app
 * shows its messages through the queue (`useNoticesStore`), never this
 * component alone: `NoticeStack` holds the place and the live regions.
 */
interface Props {
  text: string
  tone?: 'info' | 'error'
  detail?: string | undefined
}

const props = withDefaults(defineProps<Props>(), { tone: 'info', detail: undefined })
const { t } = useI18n()
</script>

<template>
  <div
    class="pointer-events-none flex w-max max-w-full items-center gap-2 rounded-control bg-ink px-3 py-1 text-sm text-page shadow-float"
  >
    <CircleAlert v-if="props.tone === 'error'" class="size-4 shrink-0" aria-hidden="true" />
    <div class="min-w-0">
      <p>{{ props.text }}</p>
      <details v-if="props.detail" class="group pointer-events-auto text-xs">
        <summary
          class="flex min-h-7 pointer-coarse:min-h-11 cursor-pointer list-none items-center gap-1 rounded-control focus-visible:outline-page"
        >
          <ChevronRight class="size-3 transition-transform group-open:rotate-90" aria-hidden="true" />
          {{ t('app.notices.details') }}
        </summary>
        <p class="pb-1 font-mono wrap-anywhere" data-testid="notice-detail">
          {{ props.detail }}
        </p>
      </details>
    </div>
    <slot name="action" />
  </div>
</template>
