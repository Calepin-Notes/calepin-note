<script setup lang="ts">
import { useId, type Component } from 'vue'

/**
 * Card to check, with a title and a line of description (starting
 * structures, template themes). Checked: an ink frame besides the box. The
 * `details` slot is part of the card but not of the label: it may hold
 * controls of its own.
 */
interface Props {
  title: string
  description: string
  icon?: Component
}

const props = withDefaults(defineProps<Props>(), { icon: undefined })
const checked = defineModel<boolean>({ required: true })
const id = useId()
</script>

<template>
  <div class="flex flex-col rounded-card border bg-surface" :class="checked ? 'border-ink' : 'border-line'">
    <label class="flex grow cursor-pointer items-start gap-3 p-3 pointer-coarse:min-h-11">
      <input
        v-model="checked"
        type="checkbox"
        :aria-labelledby="`${id}-title`"
        :aria-describedby="`${id}-description`"
        class="mt-1 size-4 shrink-0 cursor-pointer accent-accent-strong"
      />
      <component
        :is="props.icon"
        v-if="props.icon"
        class="mt-0.5 size-5 shrink-0 text-ink"
        aria-hidden="true"
      />
      <span class="flex min-w-0 flex-col">
        <span :id="`${id}-title`" class="text-sm font-semibold text-ink">{{ props.title }}</span>
        <span :id="`${id}-description`" class="text-sm text-ink-soft">{{ props.description }}</span>
      </span>
    </label>
    <div v-if="$slots.details" class="flex flex-col gap-2 pr-3 pb-3 pl-10"><slot name="details" /></div>
  </div>
</template>
