<script setup lang="ts">
import { onBeforeUnmount, ref, useId } from 'vue'

/**
 * Icon button opening a small panel (settings, filters). Closes on Escape
 * or a click outside.
 */
interface Props {
  /** Accessible name of the trigger button. */
  label: string
}

const props = defineProps<Props>()
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const panelId = useId()

function onDocumentPointer(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) close()
}

function close() {
  open.value = false
  document.removeEventListener('pointerdown', onDocumentPointer)
}

function toggle() {
  if (open.value) return close()
  open.value = true
  document.addEventListener('pointerdown', onDocumentPointer)
}

onBeforeUnmount(close)
</script>

<template>
  <div ref="root" class="relative" @keydown.escape.stop="close">
    <button
      type="button"
      :aria-label="props.label"
      :title="props.label"
      :aria-expanded="open"
      :aria-controls="open ? panelId : undefined"
      class="inline-flex size-11 items-center justify-center rounded-pill text-cocoa-soft hover:bg-butter hover:text-cocoa"
      @click="toggle"
    >
      <slot name="icon" />
    </button>
    <div
      v-if="open"
      :id="panelId"
      role="dialog"
      :aria-label="props.label"
      class="absolute right-0 z-20 mt-1 flex w-72 flex-col gap-3 rounded-control border-2 border-outline bg-white p-4 shadow-sm"
    >
      <slot />
    </div>
  </div>
</template>
