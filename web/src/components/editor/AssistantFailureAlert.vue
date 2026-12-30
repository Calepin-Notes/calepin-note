<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { AssistantFailure } from '@/helpers/assistant_errors'
import { useAssistantFailureText } from '@/composables/useAssistantFailureText'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'

/** Why the assistant's request failed (SPEC §8.7), and the button that sends it again. */
interface Props {
  failure: AssistantFailure
  canRetry: boolean
  /** Sits at the top of the editor (a phone, whose keyboard and edit bar cover the bottom). */
  atTop?: boolean
}

const props = withDefaults(defineProps<Props>(), { atTop: false })
const emit = defineEmits<{ retry: []; dismiss: [] }>()
const { t } = useI18n()
const failureText = useAssistantFailureText()
</script>

<template>
  <BaseAlert
    tone="error"
    class="absolute inset-x-2 z-20"
    :class="props.atTop ? 'top-2' : 'bottom-2'"
    data-testid="assistant-error"
  >
    <p class="break-words">{{ failureText(props.failure) }}</p>
    <div class="mt-1 flex flex-wrap gap-2">
      <BaseButton v-if="props.canRetry" @click="emit('retry')">{{ t('assistant.errors.retry') }}</BaseButton>
      <BaseButton variant="secondary" @click="emit('dismiss')">{{
        t('assistant.errors.dismiss')
      }}</BaseButton>
    </div>
  </BaseAlert>
</template>
