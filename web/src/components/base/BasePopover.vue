<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue'
import { ariaKeyShortcuts, isApplePlatform } from '@/helpers/key_display'
import BaseTooltip from './BaseTooltip.vue'

/**
 * Icon button opening a small panel (settings, filters). The focus moves
 * into the panel; Escape, a click outside or tabbing out closes it, and
 * Escape gives the focus back to the button.
 */
interface Props {
  /** Accessible name of the trigger button. */
  label: string
  /** Keys that open the panel, shown in the button's tooltip. */
  binding?: string | undefined
  /**
   * What the panel is aligned on: its button, or the nearest positioned
   * ancestor (a full-width bar, so the panel stays on a narrow screen).
   */
  anchor?: 'button' | 'container'
  /** Side of the button the panel is aligned on (`anchor: 'button'`). */
  align?: 'left' | 'right'
}

const props = withDefaults(defineProps<Props>(), { binding: undefined, anchor: 'button', align: 'right' })
const keys = computed(() => ariaKeyShortcuts(props.binding, isApplePlatform(navigator)))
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

defineExpose({ show, close })
</script>

<template>
  <div
    ref="root"
    :class="{ relative: props.anchor === 'button' }"
    @keydown.escape.stop="close(true)"
    @focusout="onFocusOut"
  >
    <button
      ref="trigger"
      type="button"
      :aria-label="props.label"
      :aria-keyshortcuts="keys"
      :aria-expanded="open"
      :aria-controls="open ? panelId : undefined"
      class="inline-flex size-7 pointer-coarse:size-11 items-center justify-center rounded-control text-ink-soft hover:bg-hover hover:text-ink"
      @click="toggle"
    >
      <slot name="icon" />
      <BaseTooltip :anchor="trigger" :text="props.label" :binding="props.binding" :disabled="open" />
    </button>
    <div
      v-if="open"
      :id="panelId"
      ref="panel"
      role="dialog"
      :aria-label="props.label"
      class="absolute z-20 mt-1 flex w-72 flex-col gap-2 rounded-control border border-line bg-surface p-3 text-sm shadow-float"
      :class="props.anchor === 'container' ? 'right-2' : props.align === 'left' ? 'left-0' : 'right-0'"
    >
      <slot />
    </div>
  </div>
</template>
