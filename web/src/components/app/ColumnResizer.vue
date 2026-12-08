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

/**
 * Pointer drag: the column follows the pointer from where the drag started.
 */
function startDrag(event: PointerEvent) {
  const handle = event.currentTarget as HTMLElement
  const startX = event.clientX
  const startWidth = props.width
  handle.setPointerCapture?.(event.pointerId)
  const onMove = (move: PointerEvent) => emit('resize', startWidth + move.clientX - startX)
  const onUp = () => {
    handle.removeEventListener('pointermove', onMove)
    handle.removeEventListener('pointerup', onUp)
  }
  handle.addEventListener('pointermove', onMove)
  handle.addEventListener('pointerup', onUp)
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
    class="group hidden w-3 shrink-0 cursor-col-resize touch-none items-stretch justify-center md:flex"
    @pointerdown="startDrag"
    @keydown.left.prevent="emit('resize', props.width - KEY_STEP)"
    @keydown.right.prevent="emit('resize', props.width + KEY_STEP)"
  >
    <span
      class="w-0.5 rounded-pill bg-outline transition-colors group-hover:bg-coral group-focus-visible:bg-coral"
    />
  </div>
</template>
