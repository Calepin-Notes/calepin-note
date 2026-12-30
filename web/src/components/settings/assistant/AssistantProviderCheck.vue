<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAssistantFailureText } from '@/composables/useAssistantFailureText'
import { useProviderCheck } from '@/composables/useProviderCheck'
import { useAssistantStore } from '@/stores/assistant'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseSearchSelect from '@/components/base/BaseSearchSelect.vue'

/**
 * Under the key and the model of the AI assistant (SPEC §8.7): a button
 * lists the provider's models, picked instead of typed; another tests the
 * key. The model's text field stays the way to name one by hand.
 */
const props = defineProps<{ hasKeyField: boolean }>()
const { t } = useI18n()
const assistant = useAssistantStore()
const check = useProviderCheck()
const { canAsk, running, models, key } = check
const failureText = useAssistantFailureText()

const provider = computed(() => assistant.settings.provider)
const options = computed(() => (models.value ?? []).map((id) => ({ value: id, label: id })))

/** What the last answer means; a service of the user's own may list its models without checking the key. */
const answer = computed(() => {
  if (check.failure.value) return failureText(check.failure.value)
  if (check.answered.value === 'models') {
    const count = models.value?.length ?? 0
    return t('assistant.settings.check.models', { count }, count)
  }
  if (check.answered.value !== 'key') return ''
  return t(`assistant.settings.check.${provider.value === 'custom' ? 'answered' : 'keyWorks'}`)
})
</script>

<template>
  <div class="flex flex-col gap-2" data-testid="assistant-check">
    <div class="flex flex-wrap gap-2">
      <BaseButton
        variant="secondary"
        :disabled="!canAsk"
        :loading="running === 'models'"
        @click="check.ask('models')"
      >
        {{ t('assistant.settings.check.showModels') }}
      </BaseButton>
      <BaseButton
        v-if="props.hasKeyField"
        variant="secondary"
        :disabled="!canAsk || key === ''"
        :loading="running === 'key'"
        @click="check.ask('key')"
      >
        {{ t('assistant.settings.check.testKey') }}
      </BaseButton>
    </div>
    <p
      role="status"
      class="text-sm break-words empty:hidden"
      :class="check.failure.value ? 'text-danger' : 'text-ink-soft'"
      data-testid="assistant-check-answer"
    >
      {{ answer }}
    </p>
    <BaseSearchSelect
      v-if="options.length > 0"
      :model-value="assistant.settings.models[provider]"
      :label="t('assistant.settings.check.modelList')"
      :placeholder="t('assistant.settings.check.choose')"
      :options="options"
      @update:model-value="assistant.setModel(provider, $event)"
    />
  </div>
</template>
