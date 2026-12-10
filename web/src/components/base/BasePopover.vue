<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId } from 'vue'

/**
 * Icon button opening a small panel (settings, filters). The focus moves
 * into the panel; Escape, a click outside or tabbing out closes it, and
 * Escape gives the focus back to the button.
 */
interface Props {
  /** Accessible name of the trigger button. */
  label: string
}

const props = defineProps<Props>()
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLElement | null>(null)
const panelId = useId()
const focusable = 'button, input, select, textarea, [tabindex]:not([tabindex="-1"])'

function onDocumentPointer(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) close()
}

function close(restoreFocus = false) {
  open.value = false
  document.removeEventListener('pointerdown', onDocumentPointer)
  if (restoreFocus) trigger.value?.focus()
}

function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && !root.value?.contains(next)) close()
}

async function toggle() {
  if (open.value) return close()
  open.value = true
  document.addEventListener('pointerdown', onDocumentPointer)
  await nextTick()
  panel.value?.querySelector<HTMLElement>(focusable)?.focus()
}

onBeforeUnmount(() => close())

/** Opens the panel from outside (a keyboard shortcut or a command). */
async function show() {
  if (!open.value) await toggle()
}

defineExpose({ show })
</script>

<template>
  <div ref="root" class="relative" @keydown.escape.stop="close(true)" @focusout="onFocusOut">
    <button
      ref="trigger"
      type="button"
      :aria-label="props.label"
      :title="props.label"
      :aria-expanded="open"
      :aria-controls="open ? panelId : undefined"
      class="inline-flex size-7 pointer-coarse:size-11 items-center justify-center rounded-control text-cocoa-soft hover:bg-butter hover:text-cocoa"
      @click="toggle"
    >
      <slot name="icon" />
    </button>
    <div
      v-if="open"
      :id="panelId"
      ref="panel"
      role="dialog"
      :aria-label="props.label"
      class="absolute right-0 z-20 mt-1 flex w-72 flex-col gap-2 rounded-control border border-outline bg-white p-3 text-ui shadow-float"
    >
      <slot />
    </div>
  </div>
</template>
