<script setup lang="ts">
interface Props {
  label: string
  width: number
  min: number
  max: number
}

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
    class="relative hidden w-px shrink-0 cursor-col-resize touch-none items-stretch justify-center bg-outline transition-colors before:absolute before:inset-y-0 before:-inset-x-1 before:z-10 hover:bg-coral focus-visible:bg-coral md:flex"
    @pointerdown="startDrag"
    @keydown.left.prevent="resizeBy(-KEY_STEP)"
    @keydown.right.prevent="resizeBy(KEY_STEP)"
    @keydown.home.prevent="resizeBy(props.min - props.width)"
    @keydown.end.prevent="resizeBy(props.max - props.width)"
  >
  </div>
</template>
