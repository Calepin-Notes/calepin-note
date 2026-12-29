<script setup lang="ts">
import { ref, useId } from 'vue'
import { useModalDialog } from '@/composables/useModalDialog'

interface Props {
  title: string
  /** `medium` for a wizard step, `wide` for content that needs room (revision history). */
  size?: 'default' | 'medium' | 'wide'
  /**
   * The user cannot dismiss the dialog (Escape) while true: only its own
   * actions close it. For a pending request whose answer is shown once.
   */
  locked?: boolean
}

const props = withDefaults(defineProps<Props>(), { size: 'default', locked: false })
const widths: Record<NonNullable<Props['size']>, string> = {
  default: 'w-[min(32rem,calc(100vw-2rem))]',
  medium: 'w-11/12 max-w-2xl',
  wide: 'w-11/12 max-w-5xl',
}
const open = defineModel<boolean>('open', { required: true })
const dialog = ref<HTMLDialogElement | null>(null)
const heading = ref<HTMLHeadingElement | null>(null)
const titleId = useId()

/**
 * Native modal <dialog>: focus trap, Escape and backdrop come from the
 * browser; the focus goes back to the trigger once closed.
 */
useModalDialog(dialog, {
  isOpen: () => open.value,
  onClosed: () => (open.value = false),
  isLocked: () => props.locked,
})

/**
 * Moves the focus to the title, so that a new step in the same dialog is read
 * from its start. Made focusable here only: opening still focuses a control.
 */
function focusTitle(): void {
  heading.value?.setAttribute('tabindex', '-1')
  heading.value?.focus()
}
defineExpose({ focusTitle })
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    class="m-auto rounded-card border border-line bg-page p-4 text-ink backdrop:bg-veil"
    :class="widths[props.size]"
  >
    <form v-if="open" method="dialog" class="flex flex-col gap-3" @submit.prevent>
      <h2 :id="titleId" ref="heading" class="text-title-section">{{ props.title }}</h2>
      <slot />
      <div class="flex flex-wrap justify-end gap-2">
        <slot name="actions" />
      </div>
    </form>
  </dialog>
</template>
