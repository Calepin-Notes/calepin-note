<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import BaseButton from '@/components/base/BaseButton.vue'

/**
 * Status and buttons of the assistant's proposal (SPEC §8.7): what Tab and
 * Escape do in the editor, within reach of a pointer or a touch screen.
 * Pressing a button never takes the focus from the editor.
 */
interface Props {
  phase: 'loading' | 'ready'
  /** Sits at the top of the editor (a phone, whose keyboard covers the bottom). */
  atTop?: boolean
}

const props = withDefaults(defineProps<Props>(), { atTop: false })
const emit = defineEmits<{ accept: []; discard: [] }>()
const { t } = useI18n()
</script>

<template>
  <div
    class="absolute inset-x-2 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center gap-2 rounded-control border border-outline bg-white px-3 py-1.5 shadow-float"
    :class="props.atTop ? 'top-2' : 'bottom-2'"
    data-testid="assistant-proposal"
    @mousedown.prevent
  >
    <p role="status" class="text-ui text-cocoa">{{ t(`assistant.proposal.status.${props.phase}`) }}</p>
    <BaseButton v-if="props.phase === 'ready'" @click="emit('accept')">
      {{ t('assistant.proposal.accept') }}
    </BaseButton>
    <BaseButton variant="secondary" @click="emit('discard')">
      {{ props.phase === 'ready' ? t('assistant.proposal.discard') : t('assistant.proposal.stop') }}
    </BaseButton>
  </div>
</template>
