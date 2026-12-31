<script setup lang="ts">
import { nextTick, type Component } from 'vue'
import { X } from 'lucide-vue-next'
import { focusMainContent } from '@/helpers/skip_link'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * Small card in a corner of the notes screen, over the "New note" button on
 * a phone (after an update, or when a newer one is to be downloaded). It
 * never takes the focus; the live region is always there, so screen readers
 * announce the card when `title` arrives.
 */
interface Props {
  /** What is announced; `null` shows no card. */
  title: string | null
  icon: Component
  dismissLabel: string
}

const props = defineProps<Props>()
const emit = defineEmits<{ dismiss: [] }>()

/** The button used leaves the page with the card: the focus goes to the notes, not nowhere. */
async function dismiss(): Promise<void> {
  emit('dismiss')
  await nextTick()
  focusMainContent()
}
</script>

<template>
  <div
    role="status"
    class="pointer-events-none absolute inset-x-4 bottom-20 z-20 flex justify-end md:fixed md:right-4 md:bottom-4 md:left-auto"
  >
    <div
      v-if="props.title"
      class="pointer-events-auto flex max-w-sm items-start gap-2 rounded-card border border-line bg-page py-2 pr-1 pl-3 text-sm text-ink shadow-float"
    >
      <component :is="props.icon" class="mt-1 size-4 shrink-0 text-accent-strong" aria-hidden="true" />
      <div class="flex min-w-0 flex-col items-start gap-2 py-0.5">
        <p class="font-semibold">{{ props.title }}</p>
        <slot />
      </div>
      <BaseIconButton :label="props.dismissLabel" @click="dismiss">
        <X class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </div>
  </div>
</template>
