<script setup lang="ts">
interface Props {
  label: string
  width: number
  min: number
  max: number
}

/**
 * Line between two columns, with a grip that shows it can be dragged. The
 * line stays 1px wide in the layout: `before` is the mouse target, shifted to
 * the right to leave the left column's scrollbar free, and `after` the
 * thicker line of the active state. On a touch screen the 44px target is on
 * the grip only: over the full height it would take taps from the lists.
 */
const props = defineProps<Props>()
const emit = defineEmits<{ resize: [width: number] }>()
const KEY_STEP = 16
let lastEmitted: number | null = null

/**
 * Emits the width kept within the bounds, only when it changes (a drag past
 * a bound or a key held at a bound would otherwise repeat the same width).
 */
function resizeTo(width: number) {
  const bounded = Math.min(props.max, Math.max(props.min, Math.round(width)))
  if (bounded === props.width || bounded === lastEmitted) return
  lastEmitted = bounded
  emit('resize', bounded)
}

/**
 * Pointer drag: the column follows the pointer from where the drag started.
 * The drag ends on release or when the browser cancels the pointer.
 */
function startDrag(event: PointerEvent) {
  const handle = event.currentTarget as HTMLElement
  const startX = event.clientX
  const startWidth = props.width
  lastEmitted = null
  handle.setPointerCapture?.(event.pointerId)
  const onMove = (move: PointerEvent) => resizeTo(startWidth + move.clientX - startX)
  const onEnd = () => {
    handle.removeEventListener('pointermove', onMove)
    handle.removeEventListener('pointerup', onEnd)
    handle.removeEventListener('pointercancel', onEnd)
  }
  handle.addEventListener('pointermove', onMove)
  handle.addEventListener('pointerup', onEnd)
  handle.addEventListener('pointercancel', onEnd)
}

function resizeBy(step: number) {
  lastEmitted = null
  resizeTo(props.width + step)
}
</script>

<template>
  <div
    role="separator"
    tabindex="0"
    aria-orientation="vertical"
    :aria-label="props.label"
    :aria-valuenow="props.width"
    :aria-valuemin="props.min"
    :aria-valuemax="props.max"
    :title="props.label"
    class="group relative hidden w-px shrink-0 cursor-col-resize touch-none items-center justify-center bg-line select-none before:absolute before:inset-y-0 before:-right-2 before:-left-0.5 before:z-10 after:absolute after:inset-y-0 after:-inset-x-px after:z-10 after:transition-colors hover:after:bg-accent-strong focus-visible:after:bg-accent-strong active:after:bg-accent-strong md:flex"
    @pointerdown="startDrag"
    @keydown.left.prevent="resizeBy(-KEY_STEP)"
    @keydown.right.prevent="resizeBy(KEY_STEP)"
    @keydown.home.prevent="resizeBy(props.min - props.width)"
    @keydown.end.prevent="resizeBy(props.max - props.width)"
  >
    <span
      aria-hidden="true"
      data-testid="column-grip"
      class="relative z-20 h-8 w-1 shrink-0 rounded-pill bg-ink-soft transition-colors group-hover:bg-accent-strong group-focus-visible:bg-accent-strong group-active:bg-accent-strong pointer-coarse:before:absolute pointer-coarse:before:-inset-x-5 pointer-coarse:before:-inset-y-1.5"
    ></span>
  </div>
</template>
