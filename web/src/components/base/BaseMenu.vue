<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue'
import { Check, Ellipsis } from 'lucide-vue-next'
import { menuSections } from '@/helpers/menu_sections'
import { useRovingFocus } from '@/composables/useRovingFocus'

export interface MenuItem {
  key: string
  label: string
  danger?: boolean
  /** Shown but inert (kept focusable, announced as unavailable). */
  disabled?: boolean
  /**
   * Set (`true` or `false`) on every item of a single-choice menu: the items
   * become radio items and the chosen one carries a check mark.
   */
  checked?: boolean
  /** Name of the group the item is in, shown once above neighbours that share it. */
  group?: string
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
  /**
   * `text`: the `trigger` slot holds visible text, which then names the
   * button together with `label` (read first, visually hidden).
   * `split`: an icon on a primary button's fill, the end of a split button
   * (right after a `BaseButton` with `rounded-r-none`).
   */
  variant?: 'icon' | 'text' | 'split'
  /** Side of the button the menu is aligned on. */
  align?: 'left' | 'right'
}

const props = withDefaults(defineProps<Props>(), {
  tabbable: true,
  variant: 'icon',
  align: 'right',
})
const emit = defineEmits<{ select: [key: string] }>()
const quiet = 'rounded-control text-cocoa-soft hover:bg-white hover:text-cocoa'
const triggerClasses: Record<NonNullable<Props['variant']>, string> = {
  icon: `${quiet} size-7 pointer-coarse:size-11`,
  text: `${quiet} h-7 pointer-coarse:h-11 gap-1 border border-cocoa-soft/75 px-2 text-xs font-medium`,
  // Colors and hover ring of a primary BaseButton.
  split:
    'size-7 pointer-coarse:size-11 rounded-r-control bg-coral-deep text-cream transition-colors hover:inset-ring-2 hover:inset-ring-white/35',
}
const sections = computed(() => menuSections(props.items))
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const menuId = useId()
const itemSelector = '[role^="menuitem"]'
const onArrows = useRovingFocus(root, itemSelector, 'vertical')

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
  const items = root.value?.querySelectorAll<HTMLButtonElement>(itemSelector)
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
      :aria-label="props.variant === 'text' ? undefined : props.label"
      :title="props.variant === 'text' ? undefined : props.label"
      aria-haspopup="menu"
      :aria-expanded="open"
      :aria-controls="open ? menuId : undefined"
      :tabindex="props.tabbable ? undefined : -1"
      class="inline-flex items-center justify-center"
      :class="triggerClasses[props.variant]"
      @click="toggle()"
      @keydown.down="onTriggerArrow"
      @keydown.up="onTriggerArrow"
    >
      <span v-if="props.variant === 'text'" class="sr-only">{{ props.label }}</span>
      <slot name="trigger"><Ellipsis class="size-4" aria-hidden="true" /></slot>
    </button>
    <ul
      v-if="open"
      :id="menuId"
      role="menu"
      class="absolute z-20 mt-1 min-w-48 max-md:max-h-96 max-md:overflow-y-auto rounded-control border border-outline bg-white p-1 shadow-float"
      :class="[props.align === 'left' ? 'left-0' : 'right-0', { 'w-max max-w-72': $slots.header }]"
    >
      <!-- Text about the menu (whose account…): not an item, so the trigger's label should tell it too. -->
      <li
        v-if="$slots.header"
        role="none"
        class="mb-1 border-b border-outline px-2 py-1.5 text-xs wrap-anywhere text-cocoa-soft"
      >
        <slot name="header" />
      </li>
      <li
        v-for="(section, index) in sections"
        :key="index"
        role="none"
        :class="{ 'mt-1 border-t border-outline pt-1': index > 0 }"
      >
        <p v-if="section.label" class="px-2 py-1 text-xs font-semibold text-cocoa-soft" aria-hidden="true">
          {{ section.label }}
        </p>
        <ul :role="section.label ? 'group' : 'none'" :aria-label="section.label ?? undefined">
          <li v-for="item in section.items" :key="item.key" role="none">
            <!-- On the butter of the current row, coral-deep is under 4.5:1 in several themes. -->
            <button
              type="button"
              :role="item.checked === undefined ? 'menuitem' : 'menuitemradio'"
              :aria-checked="item.checked"
              :aria-disabled="item.disabled ? 'true' : undefined"
              class="flex min-h-7 pointer-coarse:min-h-11 w-full items-center gap-2 rounded-tile px-2 text-left text-ui hover:bg-butter focus:bg-butter focus-visible:-outline-offset-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
              :class="item.danger ? 'text-coral-deep hover:text-cocoa focus:text-cocoa' : 'text-cocoa'"
              @click="choose(item)"
            >
              <span class="flex-1">{{ item.label }}</span>
              <Check v-if="item.checked" class="size-4 shrink-0" aria-hidden="true" />
            </button>
          </li>
        </ul>
      </li>
    </ul>
  </div>
</template>
