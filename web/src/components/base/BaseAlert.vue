<script setup lang="ts">
import { CircleAlert, Info } from 'lucide-vue-next'

interface Props {
  tone?: 'info' | 'error'
  /** One-row banner: no vertical padding, its touch targets set the height. */
  dense?: boolean
}

const props = withDefaults(defineProps<Props>(), { tone: 'info', dense: false })
</script>

<template>
  <div
    :role="props.tone === 'error' ? 'alert' : 'status'"
    class="flex gap-2 rounded-control border px-3 text-sm"
    :class="[
      props.tone === 'error' ? 'border-danger bg-danger-tint' : 'border-line bg-surface-muted',
      props.dense ? 'items-center' : 'items-start py-2',
    ]"
  >
    <component
      :is="props.tone === 'error' ? CircleAlert : Info"
      class="size-4 shrink-0"
      :class="[props.tone === 'error' ? 'text-danger' : 'text-ink', { 'mt-0.5': !props.dense }]"
      aria-hidden="true"
    />
    <div :class="{ 'min-w-0 flex-1': props.dense }"><slot /></div>
  </div>
</template>
