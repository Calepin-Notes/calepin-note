<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { brand } from '@calepin/shared/brand'
import {
  assistantBaseUrl,
  assistantFieldLimits,
  assistantProviders,
  endpointError,
  providerProfiles,
  type AssistantProvider,
} from '@/helpers/assistant_settings'
import { isDesktop } from '@/api/server_url'
import { useAssistantStore } from '@/stores/assistant'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import BaseToggle from '@/components/base/BaseToggle.vue'
import BaseSection from '@/components/base/BaseSection.vue'
import AssistantPrompts from './AssistantPrompts.vue'
import AssistantProviderCheck from './AssistantProviderCheck.vue'

/**
 * « Assistant IA » (SPEC §8.7, §9): the master switch and the user's key,
 * kept on this device only (hence the warning: in this browser's storage, or
 * in the system keychain of the desktop app); the provider, its model, its
 * address and the user's own prompts, which follow the account. An address
 * changed on another device is confirmed here before it is used.
 */
const { t } = useI18n()
const assistant = useAssistantStore()

const keyWarning = computed(() =>
  assistant.keysInKeychain ? 'assistant.settings.warningKeychain' : 'assistant.settings.warning'
)

const providerOptions = computed(() =>
  assistantProviders.map((value) => ({ value, label: t(`assistant.settings.providers.${value}`) }))
)
const provider = computed(() => assistant.settings.provider)
const profile = computed(() => providerProfiles[provider.value])
const isLocal = computed(() => provider.value === 'ollama' || provider.value === 'lmstudio')
/** The desktop app calls the provider natively: no CORS to ask of it. */
const desktop = isDesktop()

const baseUrlError = computed(() => {
  const error = endpointError(assistant.settings.customBaseUrl)
  return error ? t(`assistant.settings.baseUrlErrors.${error}`) : null
})

const status = computed(() => {
  if (!assistant.settings.enabled) return 'off'
  if (assistant.unconfirmedAddress) return 'unconfirmed'
  return assistant.available ? 'ready' : 'incomplete'
})
</script>

<template>
  <BaseSection :title="t('assistant.settings.title')" :description="t('assistant.settings.description')">
    <div class="flex flex-col gap-4" data-testid="assistant-section">
      <BaseToggle
        :model-value="assistant.settings.enabled"
        :label="t('assistant.settings.enabled')"
        :hint="t('assistant.settings.enabledHint')"
        @update:model-value="assistant.update('enabled', $event)"
      />
      <template v-if="assistant.settings.enabled">
        <BaseAlert>
          <p>{{ t(keyWarning, { name: brand.name }) }}</p>
          <p class="mt-1">{{ t('assistant.settings.privacy') }}</p>
        </BaseAlert>
        <BaseSelect
          :model-value="provider"
          :label="t('assistant.settings.provider')"
          :options="providerOptions"
          @update:model-value="assistant.update('provider', $event as AssistantProvider)"
        />
        <BaseTextField
          v-if="provider === 'custom'"
          :model-value="assistant.settings.customBaseUrl"
          :label="t('assistant.settings.baseUrl')"
          :hint="t('assistant.settings.baseUrlHint')"
          :error="baseUrlError"
          :maxlength="assistantFieldLimits.baseUrl"
          @update:model-value="assistant.update('customBaseUrl', $event)"
        />
        <p v-else-if="profile.baseUrl" class="text-sm text-ink-soft" data-testid="assistant-endpoint">
          {{ t('assistant.settings.endpoint', { url: assistantBaseUrl(assistant.settings) }) }}
        </p>
        <BaseAlert v-if="assistant.unconfirmedAddress" data-testid="assistant-confirm-address">
          <p>{{ t('assistant.settings.confirmAddress.body') }}</p>
          <p class="mt-1 font-medium break-all">{{ assistant.unconfirmedAddress }}</p>
          <BaseButton class="mt-2" variant="secondary" @click="assistant.confirmAddress()">
            {{ t('assistant.settings.confirmAddress.action') }}
          </BaseButton>
        </BaseAlert>
        <p
          v-if="provider === 'custom' && !desktop"
          class="text-sm text-ink-soft"
          data-testid="assistant-cors-hint"
        >
          {{ t('assistant.settings.corsHint') }}
        </p>
        <p v-if="isLocal" class="text-sm text-ink-soft" data-testid="assistant-local-hint">
          {{ t(desktop ? 'assistant.settings.localHintDesktop' : 'assistant.settings.localHint') }}
        </p>
        <BaseTextField
          v-if="!isLocal"
          :key="`key-${provider}`"
          :model-value="assistant.keys[provider]"
          type="password"
          autocomplete="new-password"
          :label="t('assistant.settings.key')"
          :hint="profile.keyRequired ? undefined : t('assistant.settings.keyHintOptional')"
          :maxlength="assistantFieldLimits.key"
          @update:model-value="assistant.setKey(provider, $event)"
        />
        <BaseTextField
          :key="`model-${provider}`"
          :model-value="assistant.settings.models[provider]"
          :label="t('assistant.settings.model')"
          :hint="t('assistant.settings.modelHint')"
          :maxlength="assistantFieldLimits.model"
          @update:model-value="assistant.setModel(provider, $event)"
        />
        <AssistantProviderCheck :has-key-field="!isLocal" />
      </template>
      <p role="status" class="text-sm text-ink-soft" data-testid="assistant-status" :data-status="status">
        {{ t(`assistant.settings.status.${status}`) }}
      </p>
      <AssistantPrompts v-if="assistant.settings.enabled" />
    </div>
  </BaseSection>
</template>
