<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, toRef, watch } from 'vue'
import { useTooltip } from '@/composables/useTooltip'
import { placePopover } from '@/helpers/popover_position'
import BaseKbd from './BaseKbd.vue'

/**
 * Name of an icon-only control, with its shortcut, on hover and on keyboard
 * focus (issue #326). Put it inside the control and give it the control as
 * `anchor`. It only repeats what the control already tells assistive
 * technologies (`aria-label`, `aria-keyshortcuts`), so it is hidden from
 * them and lets the pointer through. A native popover: it is drawn above
 * open dialogs and never cut by a scrolling column.
 */
interface Props {
  anchor: HTMLElement | null
  text: string
  /** Keys of the control (`mod+e`), shown as key caps. */
  binding?: string | undefined
  /** Never shown (its menu is open, its text is already visible). */
  disabled?: boolean
}

const props = withDefaults(defineProps<Props>(), { binding: undefined, disabled: false })
const bubble = ref<HTMLElement | null>(null)
const position = ref({ top: 0, left: 0 })
const { shown, hide } = useTooltip(toRef(props, 'anchor'), () => !props.disabled)

/** Follows the control; goes away with it when it is scrolled out of the window. */
function place(): void {
  if (!props.anchor || !bubble.value) return
  const { top, left, width, height } = props.anchor.getBoundingClientRect()
  const placed = placePopover(
    { top, left, width, height },
    { width: bubble.value.offsetWidth, height: bubble.value.offsetHeight },
    { width: window.innerWidth, height: window.innerHeight },
    { gap: 6 }
  )
  if (placed.placement === 'center') hide()
  else position.value = placed
}

function follow(on: boolean): void {
  const change = on ? window.addEventListener : window.removeEventListener
  change('scroll', place, true)
  change('resize', place)
}

watch(shown, async (isShown) => {
  follow(isShown)
  if (!isShown) return
  await nextTick()
  bubble.value?.showPopover?.()
  place()
})
watch(
  () => [props.text, props.binding],
  () => place(),
  { flush: 'post' }
)
onBeforeUnmount(() => follow(false))
</script>

<template>
  <span
    v-if="shown"
    ref="bubble"
    popover="manual"
    aria-hidden="true"
    data-testid="tooltip"
    class="pointer-events-none fixed inset-auto m-0 flex w-max max-w-72 items-center gap-2 rounded-control border border-line bg-surface px-2 py-1 text-left font-body text-xs font-medium wrap-anywhere whitespace-normal text-ink shadow-float"
    :style="{ top: `${position.top}px`, left: `${position.left}px` }"
  >
    {{ props.text }}
    <BaseKbd v-if="props.binding" :binding="props.binding" class="shrink-0" />
  </span>
</template>
