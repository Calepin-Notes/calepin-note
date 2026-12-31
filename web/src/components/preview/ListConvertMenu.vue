<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check } from 'lucide-vue-next'
import { listTargets, type ListKind, type ListTarget } from '@/helpers/list_conversion'
import { useRovingFocus } from '@/composables/useRovingFocus'

/**
 * What a list of the preview can become (SPEC §8.3). The button it hangs from
 * is written by the Markdown renderer, hence not a `BaseMenu`. Placed in the
 * window, above the button when there is no room under it.
 */
interface Props {
  anchor: HTMLElement
  /** Kind of the list now, `null` when its items differ. */
  kind: ListKind | null
}

const props = defineProps<Props>()
const emit = defineEmits<{ select: [target: ListTarget]; close: [] }>()
const { t } = useI18n()
const menu = ref<HTMLElement | null>(null)
const position = ref({ top: 0, left: 0 })
const itemSelector = '[role="menuitemradio"]'
const onArrows = useRovingFocus(menu, itemSelector, 'vertical')
/** Room kept between the menu and its button, or the edge of the window. */
const gap = 4

function place(): void {
  const box = props.anchor.getBoundingClientRect()
  const { offsetWidth: width = 0, offsetHeight: height = 0 } = menu.value ?? {}
  const below = box.bottom + gap
  position.value = {
    top: below + height > window.innerHeight ? Math.max(box.top - gap - height, gap) : below,
    left: Math.max(box.right - width, gap),
  }
}

/** Closes the menu and gives the focus back to its button. */
function leave(): void {
  props.anchor.focus()
  emit('close')
}

function isOutside(target: EventTarget | null): boolean {
  return target instanceof Node && !menu.value?.contains(target) && !props.anchor.contains(target)
}

function onOutside(event: Event): void {
  if (isOutside(event.target)) emit('close')
}

function onFocusOut(event: FocusEvent): void {
  if (isOutside(event.relatedTarget)) emit('close')
}

onMounted(async () => {
  props.anchor.setAttribute('aria-expanded', 'true')
  document.addEventListener('pointerdown', onOutside)
  window.addEventListener('scroll', onOutside, true)
  window.addEventListener('resize', place)
  place()
  await nextTick()
  const items = [...(menu.value?.querySelectorAll<HTMLElement>(itemSelector) ?? [])]
  const checked = items.find((item) => item.getAttribute('aria-checked') === 'true')
  ;(checked ?? items[0])?.focus({ preventScroll: true })
})
onBeforeUnmount(() => {
  props.anchor.removeAttribute('aria-expanded')
  document.removeEventListener('pointerdown', onOutside)
  window.removeEventListener('scroll', onOutside, true)
  window.removeEventListener('resize', place)
})
</script>

<template>
  <div
    ref="menu"
    role="menu"
    :aria-label="t('editor.preview.listMenu.label')"
    class="fixed top-(--menu-top) left-(--menu-left) z-20 flex min-w-48 flex-col rounded-control border border-line bg-surface p-1 shadow-float"
    :style="{ '--menu-top': `${position.top}px`, '--menu-left': `${position.left}px` }"
    data-testid="list-convert-menu"
    @keydown="onArrows"
    @keydown.escape.stop.prevent="leave"
    @focusout="onFocusOut"
  >
    <button
      v-for="target in listTargets"
      :key="target"
      type="button"
      role="menuitemradio"
      :aria-checked="target === props.kind"
      class="flex min-h-7 w-full items-center gap-2 rounded-tile px-2 text-left text-sm text-ink hover:bg-hover focus:bg-hover focus-visible:-outline-offset-2 pointer-coarse:min-h-11"
      @click="emit('select', target)"
    >
      <span class="flex-1">{{ t(`editor.preview.listMenu.${target}`) }}</span>
      <Check v-if="target === props.kind" class="size-4 shrink-0" aria-hidden="true" />
    </button>
  </div>
</template>
