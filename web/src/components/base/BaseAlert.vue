<script setup lang="ts">
import { CircleAlert, Info } from 'lucide-vue-next'

interface Props {
  tone?: 'info' | 'error'
}

const props = withDefaults(defineProps<Props>(), { tone: 'info' })
</script>

<template>
  <div
    :role="props.tone === 'error' ? 'alert' : 'status'"
    class="flex items-start gap-3 rounded-control border-2 px-4 py-3 text-sm"
    :class="props.tone === 'error' ? 'border-rose bg-rose/40' : 'border-outline bg-butter'"
  >
    <component
      :is="props.tone === 'error' ? CircleAlert : Info"
      class="mt-0.5 size-4 shrink-0"
      :class="props.tone === 'error' ? 'text-coral-deep' : 'text-cocoa'"
      aria-hidden="true"
    />
    <div><slot /></div>
  </div>
</template>
