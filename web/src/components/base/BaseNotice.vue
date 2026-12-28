<script setup lang="ts">
/**
 * Short floating message at the bottom of the screen, announced to screen
 * readers. Slot `action`: a `BaseNoticeButton`. The live region is always
 * rendered: it must exist before its text changes.
 */
interface Props {
  /** Empty: nothing on screen. */
  text: string
  /** Height above the bottom edge, so that several notices can show at once. */
  level?: 'low' | 'middle' | 'high'
}

const props = withDefaults(defineProps<Props>(), { level: 'low' })

const levels: Record<NonNullable<Props['level']>, string> = {
  low: 'bottom-4',
  middle: 'bottom-14',
  // Also above the phone's floating "New note" button.
  high: 'bottom-24',
}
</script>

<template>
  <div
    role="status"
    class="pointer-events-none fixed left-1/2 z-50 -translate-x-1/2 rounded-control px-3 py-1 text-ui shadow-float"
    :class="[
      levels[props.level],
      props.text ? 'flex w-max max-w-11/12 items-center gap-2 bg-cocoa text-cream' : 'sr-only',
    ]"
  >
    <template v-if="props.text">
      <span class="min-w-0">{{ props.text }}</span>
      <slot name="action" />
    </template>
  </div>
</template>
