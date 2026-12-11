<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { assistantPresets, presetInstructions, type CustomPrompt } from '@/helpers/assistant_prompts'
import type { PromptPlacement } from '@/helpers/assistant_placement'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'

/**
 * Prompt of the inline AI assistant, next to the selected passage (SPEC
 * §8.7): a free instruction, the presets and the user's own prompts.
 */
interface Props {
  placement: PromptPlacement
  prompts: readonly CustomPrompt[]
}

const props = defineProps<Props>()
const emit = defineEmits<{ submit: [instruction: string]; cancel: [] }>()
const { t } = useI18n()
const panel = ref<HTMLElement | null>(null)
const instruction = ref('')

const position = computed(() => ({
  left: `${props.placement.left}px`,
  top: props.placement.top === undefined ? undefined : `${props.placement.top}px`,
  bottom: props.placement.bottom === undefined ? undefined : `${props.placement.bottom}px`,
}))

onMounted(() => panel.value?.querySelector('input')?.focus())

function submit(): void {
  if (instruction.value.trim() !== '') emit('submit', instruction.value)
}
</script>

<template>
  <div
    ref="panel"
    role="dialog"
    :aria-label="t('assistant.prompt.label')"
    class="absolute z-30 flex max-h-80 w-80 max-w-full flex-col gap-2 overflow-y-auto rounded-control border border-outline bg-white p-2 shadow-float"
    :style="position"
    data-testid="assistant-prompt"
    @keydown.escape.prevent.stop="emit('cancel')"
  >
    <form class="flex items-end gap-2" @submit.prevent="submit">
      <BaseTextField v-model="instruction" :label="t('assistant.prompt.instruction')" class="flex-1" />
      <BaseButton type="submit" :disabled="instruction.trim() === ''">
        {{ t('assistant.prompt.submit') }}
      </BaseButton>
    </form>
    <section :aria-label="t('assistant.prompt.presets')" class="flex flex-wrap gap-1">
      <BaseButton
        v-for="preset in assistantPresets"
        :key="preset"
        variant="secondary"
        :data-preset="preset"
        @click="emit('submit', presetInstructions[preset])"
      >
        {{ t(`assistant.prompt.preset.${preset}`) }}
      </BaseButton>
    </section>
    <section
      v-if="props.prompts.length > 0"
      :aria-label="t('assistant.prompt.custom')"
      class="flex flex-wrap gap-1 border-t border-outline pt-2"
    >
      <BaseButton
        v-for="prompt in props.prompts"
        :key="prompt.id"
        variant="secondary"
        @click="emit('submit', prompt.instruction)"
      >
        {{ prompt.name }}
      </BaseButton>
    </section>
    <div class="flex justify-end">
      <BaseButton variant="secondary" @click="emit('cancel')">{{ t('assistant.prompt.cancel') }}</BaseButton>
    </div>
  </div>
</template>
