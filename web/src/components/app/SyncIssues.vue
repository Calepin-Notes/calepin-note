<script setup lang="ts">
import { nextTick, ref, useId, useTemplateRef } from 'vue'
import { CircleAlert } from 'lucide-vue-next'

/**
 * Things kept on this device only, in the sync indicator: a button with
 * their count opens the panel (default slot) that lists them.
 */
interface Props {
  /** Text of the button: how many things wait. */
  label: string
  /** The panel pushes what is around it (sidebar, phone panel) instead of floating, where it would leave the screen. */
  inline?: boolean
}

const props = withDefaults(defineProps<Props>(), { inline: false })
const open = ref(false)
const panelId = useId()
const panel = useTemplateRef('panel')

/** Opens or closes the panel; opened, it is scrolled into view (a short sidebar scrolls). */
async function toggle(): Promise<void> {
  open.value = !open.value
  if (!open.value) return
  await nextTick()
  panel.value?.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <div :class="props.inline ? 'w-full' : 'relative'">
    <button
      type="button"
      class="inline-flex min-h-7 pointer-coarse:min-h-11 items-center gap-2 rounded-control bg-warning-tint px-3 text-ui font-semibold text-cocoa transition-colors hover:bg-warning/25"
      :aria-expanded="open"
      :aria-controls="panelId"
      @click="toggle"
    >
      <CircleAlert class="size-4 text-warning" aria-hidden="true" />
      {{ props.label }}
    </button>
    <div
      v-show="open"
      :id="panelId"
      ref="panel"
      class="mt-1 flex flex-col gap-2 rounded-control border border-outline bg-white p-3 text-ui"
      :class="{ 'absolute right-0 z-20 w-72 shadow-float': !props.inline }"
    >
      <slot />
    </div>
  </div>
</template>
