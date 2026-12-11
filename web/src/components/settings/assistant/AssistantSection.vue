<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { brand } from '@calepin/shared/brand'
import {
  assistantFieldLimits,
  assistantProviders,
  endpointError,
  type AssistantProvider,
} from '@/helpers/assistant_settings'
import { useAssistantStore } from '@/stores/assistant'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseRadioGroup from '@/components/base/BaseRadioGroup.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import BaseToggle from '@/components/base/BaseToggle.vue'
import SettingsSection from '../SettingsSection.vue'
import AssistantPrompts from './AssistantPrompts.vue'

/**
 * « Assistant IA » (SPEC §8.7, §9): the master switch, the provider, its
 * model and the user's key, kept in this browser only (hence the warning),
 * and the user's own prompts.
 */
const { t } = useI18n()
const assistant = useAssistantStore()

const providerOptions = computed(() =>
  assistantProviders.map((value) => ({ value, label: t(`assistant.settings.providers.${value}`) }))
)
const provider = computed(() => assistant.settings.provider)
const modelField = computed(() => (provider.value === 'anthropic' ? 'anthropicModel' : 'openaiModel'))

const baseUrlError = computed(() => {
  const error = endpointError(assistant.settings.openaiBaseUrl)
  return error ? t(`assistant.settings.baseUrlErrors.${error}`) : null
})

const status = computed(() => {
  if (!assistant.settings.enabled) return 'off'
  return assistant.available ? 'ready' : 'incomplete'
})
</script>

<template>
  <SettingsSection :title="t('assistant.settings.title')" :description="t('assistant.settings.description')">
    <div class="flex flex-col gap-4" data-testid="assistant-section">
      <BaseToggle
        :model-value="assistant.settings.enabled"
        :label="t('assistant.settings.enabled')"
        :hint="t('assistant.settings.enabledHint')"
        @update:model-value="assistant.update('enabled', $event)"
      />
      <template v-if="assistant.settings.enabled">
        <BaseAlert>
          <p>{{ t('assistant.settings.warning', { name: brand.name }) }}</p>
          <p class="mt-1">{{ t('assistant.settings.privacy') }}</p>
        </BaseAlert>
        <BaseRadioGroup
          :model-value="provider"
          :legend="t('assistant.settings.provider')"
          :options="providerOptions"
          @update:model-value="assistant.update('provider', $event as AssistantProvider)"
        />
        <BaseTextField
          v-if="provider === 'openai'"
          :model-value="assistant.settings.openaiBaseUrl"
          :label="t('assistant.settings.baseUrl')"
          :hint="t('assistant.settings.baseUrlHint')"
          :error="baseUrlError"
          :maxlength="assistantFieldLimits.baseUrl"
          @update:model-value="assistant.update('openaiBaseUrl', $event)"
        />
        <BaseTextField
          :key="`model-${provider}`"
          :model-value="assistant.settings[modelField]"
          :label="t('assistant.settings.model')"
          :hint="t('assistant.settings.modelHint')"
          :maxlength="assistantFieldLimits.model"
          @update:model-value="assistant.update(modelField, $event)"
        />
        <BaseTextField
          :key="`key-${provider}`"
          :model-value="assistant.keys[provider]"
          type="password"
          :label="t('assistant.settings.key')"
          :hint="provider === 'openai' ? t('assistant.settings.keyHintOptional') : undefined"
          :maxlength="assistantFieldLimits.key"
          @update:model-value="assistant.setKey(provider, $event)"
        />
      </template>
      <p role="status" class="text-sm text-cocoa-soft" data-testid="assistant-status" :data-status="status">
        {{ t(`assistant.settings.status.${status}`) }}
      </p>
      <AssistantPrompts v-if="assistant.settings.enabled" />
    </div>
  </SettingsSection>
</template>
