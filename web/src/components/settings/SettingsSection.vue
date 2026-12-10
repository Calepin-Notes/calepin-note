<script setup lang="ts">
import { useId } from 'vue'
import BaseCard from '@/components/base/BaseCard.vue'

interface Props {
  title: string
  description?: string
}

const props = withDefaults(defineProps<Props>(), { description: '' })
const headingId = useId()
</script>

<template>
  <BaseCard :aria-labelledby="headingId">
    <h2 :id="headingId" class="font-display text-base font-semibold text-cocoa">{{ props.title }}</h2>
    <p v-if="props.description" class="mt-1 text-sm text-cocoa-soft">{{ props.description }}</p>
    <div class="mt-3 flex flex-col gap-4">
      <slot />
    </div>
  </BaseCard>
</template>
