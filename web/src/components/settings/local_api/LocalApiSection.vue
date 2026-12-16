<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { localApiAddress, localApiPortRange, parseLocalApiPort } from '@/helpers/local_api_settings'
import { useLocalApiStore } from '@/stores/local_api'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import BaseToggle from '@/components/base/BaseToggle.vue'
import SettingsSection from '../SettingsSection.vue'
import LocalApiToken from './LocalApiToken.vue'

/**
 * « Serveur local » (SPEC §8.10, desktop app only): turns the local HTTP
 * server for scripts on or off, picks its port, says whether it runs and
 * shows its token. Hidden where there is no native side (web, note window).
 */
const { t } = useI18n()
const localApi = useLocalApiStore()

const enabled = computed({
  get: () => localApi.settings.enabled,
  set: (value: boolean) => void localApi.setEnabled(value),
})
const portText = ref(String(localApi.settings.port))
const portError = ref<string | null>(null)
watch(
  () => localApi.settings.port,
  (port) => {
    portText.value = String(port)
  }
)

function applyPort() {
  const port = parseLocalApiPort(portText.value)
  portError.value = port === null ? t('settings.localApi.portInvalid', localApiPortRange) : null
  if (port !== null && port !== localApi.settings.port) void localApi.setPort(port)
}

const status = computed(() =>
  localApi.state === 'running'
    ? t('settings.localApi.status.running', { address: localApiAddress(localApi.settings.port) })
    : t(`settings.localApi.status.${localApi.state}`)
)
</script>

<template>
  <SettingsSection
    v-if="localApi.available"
    :title="t('settings.localApi.title')"
    :description="t('settings.localApi.description')"
  >
    <div class="flex flex-col gap-3" data-testid="local-api-section">
      <BaseToggle
        v-model="enabled"
        :label="t('settings.localApi.enable')"
        :hint="t('settings.localApi.enableHint')"
      />
      <form class="flex flex-wrap items-start gap-2" novalidate @submit.prevent="applyPort">
        <BaseTextField
          v-model="portText"
          class="w-40"
          inputmode="numeric"
          :label="t('settings.localApi.port')"
          :hint="t('settings.localApi.portHint', localApiPortRange)"
          :error="portError"
        />
        <!-- Level with the field, under its label: the hint below stays tied to the field. -->
        <BaseButton type="submit" variant="secondary" class="mt-5">{{
          t('settings.localApi.applyPort')
        }}</BaseButton>
      </form>
      <p class="text-sm font-semibold text-cocoa" role="status" data-testid="local-api-status">
        {{ status }}
      </p>
      <BaseAlert v-if="localApi.state === 'failed' && localApi.failure" tone="error">
        {{ t(`settings.localApi.failure.${localApi.failure}`, { port: localApi.settings.port }) }}
      </BaseAlert>
      <LocalApiToken v-if="localApi.settings.enabled" />
    </div>
  </SettingsSection>
</template>
