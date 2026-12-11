<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useModalDialog } from '@/composables/useModalDialog'
import {
  highlightRect,
  isInViewport,
  placePopover,
  type PopoverPosition,
  type Rect,
} from '@/helpers/popover_position'

/**
 * Popover anchored on a control of the page, which it highlights (the tour
 * of the app). A native modal `<dialog>`: the focus moves into it and is
 * trapped there, Escape closes it, and the focus goes back where it was.
 * It is placed by our own geometry (`placePopover`), follows the anchor
 * when the window is resized or scrolled, and is centered without an
 * anchor. Title, counter and text are a live region: a new step is read.
 * Give `autofocus` to the main button of the `actions` slot.
 */
interface Props {
  /** Control to point at; `null` centers the popover. */
  anchor: HTMLElement | null
  title: string
  /** Position in a sequence ("2 of 8"), shown above the title. */
  counter?: string
}

const props = withDefaults(defineProps<Props>(), { counter: '' })
const open = defineModel<boolean>('open', { required: true })
const dialog = ref<HTMLDialogElement | null>(null)
const titleId = useId()
const bodyId = useId()
const position = ref<PopoverPosition>({ top: 0, left: 0, placement: 'center' })
const highlight = ref<Rect | null>(null)

function anchorRect(): Rect | null {
  if (!props.anchor?.isConnected) return null
  const { top, left, width, height } = props.anchor.getBoundingClientRect()
  return { top, left, width, height }
}

/** Places the popover and the highlight from where the anchor is now. */
function place(): void {
  const element = dialog.value
  if (!element || !open.value) return
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  const rect = anchorRect()
  const shown = rect && isInViewport(rect, viewport) ? rect : null
  position.value = placePopover(shown, { width: element.offsetWidth, height: element.offsetHeight }, viewport)
  highlight.value = shown ? highlightRect(shown) : null
}

/** Brings the anchor into view (without animation), then places the popover. */
async function follow(): Promise<void> {
  props.anchor?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  await nextTick()
  place()
}

useModalDialog(dialog, { isOpen: () => open.value, onClosed: () => (open.value = false), onShown: follow })
watch(() => [props.anchor, props.title, props.counter], follow, { flush: 'post' })

onMounted(() => {
  window.addEventListener('resize', place)
  window.addEventListener('scroll', place, true)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', place)
  window.removeEventListener('scroll', place, true)
})
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    :aria-describedby="bodyId"
    :data-placement="position.placement"
    class="fixed inset-auto top-(--popover-top) left-(--popover-left) m-0 w-80 rounded-card border border-outline bg-white p-3 text-cocoa shadow-float backdrop:bg-transparent motion-safe:transition-all"
    :style="{ '--popover-top': `${position.top}px`, '--popover-left': `${position.left}px` }"
  >
    <template v-if="open">
      <div
        v-if="highlight"
        aria-hidden="true"
        class="pointer-events-none fixed top-(--highlight-top) left-(--highlight-left) h-(--highlight-height) w-(--highlight-width) rounded-control ring-2 ring-coral-deep motion-safe:transition-all"
        :style="{
          '--highlight-top': `${highlight.top}px`,
          '--highlight-left': `${highlight.left}px`,
          '--highlight-width': `${highlight.width}px`,
          '--highlight-height': `${highlight.height}px`,
        }"
        data-testid="popover-highlight"
      />
      <form method="dialog" class="flex flex-col gap-2" @submit.prevent>
        <div aria-live="polite" aria-atomic="true" class="flex flex-col gap-1">
          <p v-if="props.counter" class="font-mono text-xs text-cocoa-soft" data-testid="popover-counter">
            {{ props.counter }}
          </p>
          <h2 :id="titleId" class="text-base font-semibold">{{ props.title }}</h2>
          <div :id="bodyId" class="text-ui text-cocoa"><slot /></div>
        </div>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <slot name="actions" />
        </div>
      </form>
    </template>
  </dialog>
</template>
