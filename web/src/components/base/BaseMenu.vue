<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId } from 'vue'
import { Ellipsis } from 'lucide-vue-next'
import { useRovingFocus } from '@/composables/useRovingFocus'

export interface MenuItem {
  key: string
  label: string
  danger?: boolean
  /** Shown but inert (kept focusable, announced as unavailable). */
  disabled?: boolean
}

interface Props {
  /** Accessible name of the trigger button. */
  label: string
  items: readonly MenuItem[]
  /**
   * Whether the trigger is a tab stop (`false` inside a composite widget
   * such as a tree, whose focused row makes it reachable).
   */
  tabbable?: boolean
}

const props = withDefaults(defineProps<Props>(), { tabbable: true })
const emit = defineEmits<{ select: [key: string] }>()
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const menuId = useId()
const onArrows = useRovingFocus(root, '[role="menuitem"]', 'vertical')

function onDocumentPointer(event: PointerEvent) {
  if (!root.value?.contains(event.target as Node)) close()
}

/** Closes the menu; `restoreFocus` gives the focus back to the trigger (Escape, a choice). */
function close(restoreFocus = false) {
  open.value = false
  document.removeEventListener('pointerdown', onDocumentPointer)
  if (restoreFocus) trigger.value?.focus()
}

/** Tabbing out closes the menu (a click outside is handled on pointerdown). */
function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && !root.value?.contains(next)) close()
}

/** Opens or closes the menu; opening focuses its first item (or its last one). */
async function toggle(focus: 'first' | 'last' = 'first') {
  if (open.value) return close()
  open.value = true
  document.addEventListener('pointerdown', onDocumentPointer)
  await nextTick()
  const items = root.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
  items?.[focus === 'first' ? 0 : items.length - 1]?.focus()
}

/** Down and Up on the closed menu's button open it (WAI-ARIA menu button). */
function onTriggerArrow(event: KeyboardEvent) {
  if (open.value || event.altKey || event.ctrlKey || event.metaKey) return
  event.preventDefault()
  void toggle(event.key === 'ArrowUp' ? 'last' : 'first')
}

function choose(item: MenuItem) {
  if (item.disabled) return
  close(true)
  emit('select', item.key)
}

onBeforeUnmount(() => close())

/** Opens the menu from outside (a keyboard shortcut) and focuses its first item. */
async function show() {
  if (!open.value) await toggle()
}

defineExpose({ show })
</script>

<template>
  <div
    ref="root"
    class="relative"
    @keydown.escape.stop="close(true)"
    @keydown="onArrows"
    @focusout="onFocusOut"
  >
    <button
      ref="trigger"
      type="button"
      :aria-label="props.label"
      :title="props.label"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      :tabindex="props.tabbable ? undefined : -1"
      class="inline-flex size-7 pointer-coarse:size-11 items-center justify-center rounded-control text-cocoa-soft hover:bg-white hover:text-cocoa"
      @click="toggle()"
      @keydown.down="onTriggerArrow"
      @keydown.up="onTriggerArrow"
    >
      <Ellipsis class="size-4" aria-hidden="true" />
    </button>
    <ul
      v-if="open"
      :id="menuId"
      role="menu"
      class="absolute right-0 z-20 mt-1 min-w-48 rounded-control border border-outline bg-white p-1 shadow-float"
    >
      <li v-for="item in props.items" :key="item.key" role="none">
        <button
          type="button"
          role="menuitem"
          :aria-disabled="item.disabled ? 'true' : undefined"
          class="flex min-h-7 pointer-coarse:min-h-11 w-full items-center rounded-tile px-2 text-left text-ui hover:bg-butter focus:bg-butter focus-visible:-outline-offset-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
          :class="item.danger ? 'text-coral-deep' : 'text-cocoa'"
          @click="choose(item)"
        >
          {{ item.label }}
        </button>
      </li>
    </ul>
  </div>
</template>
