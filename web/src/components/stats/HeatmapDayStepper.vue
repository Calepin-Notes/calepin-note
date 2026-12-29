<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * Day of the activity grid spelled out between two buttons, on a touch
 * screen: the squares are too small for a finger (12px), so a tap lands
 * near a day and these 44px buttons reach the exact one. `previous` and
 * `next` tell whether there is a day on that side.
 */
interface Props {
  previous: boolean
  next: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{ step: [days: -1 | 1] }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex w-full items-center gap-1" data-testid="heatmap-stepper">
    <BaseIconButton
      :label="t('stats.heatmap.previousDay')"
      :disabled="!props.previous"
      @click="emit('step', -1)"
    >
      <ChevronLeft class="size-4" aria-hidden="true" />
    </BaseIconButton>
    <p class="min-w-0 flex-1 text-center" role="status" data-testid="activity-heatmap-detail">
      <slot />
    </p>
    <BaseIconButton :label="t('stats.heatmap.nextDay')" :disabled="!props.next" @click="emit('step', 1)">
      <ChevronRight class="size-4" aria-hidden="true" />
    </BaseIconButton>
  </div>
</template>
