<script setup lang="ts">
import { onMounted, ref, useId, watch } from 'vue'

interface Props {
  title: string
  /** `wide` for content that needs room (revision history). */
  size?: 'default' | 'wide'
}

const props = withDefaults(defineProps<Props>(), { size: 'default' })
const widths: Record<NonNullable<Props['size']>, string> = {
  default: 'w-[min(32rem,calc(100vw-2rem))]',
  wide: 'w-11/12 max-w-5xl',
}
const open = defineModel<boolean>('open', { required: true })
const dialog = ref<HTMLDialogElement | null>(null)
const titleId = useId()

/**
 * Native modal <dialog>: focus trap, Escape and backdrop come from the browser.
 */
function sync(isOpen: boolean) {
  const element = dialog.value
  if (!element) return
  if (isOpen && !element.open) element.showModal?.()
  if (!isOpen && element.open) element.close()
}

/** After render, so the browser focuses the first field of the content. */
watch(open, sync, { flush: 'post' })
onMounted(() => sync(open.value))
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    class="m-auto rounded-card border-2 border-outline bg-cream p-6 text-cocoa backdrop:bg-scrim/30"
    :class="widths[props.size]"
    @close="open = false"
  >
    <form v-if="open" method="dialog" class="flex flex-col gap-5" @submit.prevent>
      <h2 :id="titleId" class="text-xl font-extrabold">{{ props.title }}</h2>
      <slot />
      <div class="flex flex-wrap justify-end gap-3">
        <slot name="actions" />
      </div>
    </form>
  </dialog>
</template>
