<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TwoFactorProtectedInput } from '@calepin/shared'
import { ShieldCheck, ShieldOff } from 'lucide-vue-next'
import { useOnline } from '@/composables/useOnline'
import { useTwoFactorSettings } from '@/composables/useTwoFactorSettings'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import SettingsSection from '../SettingsSection.vue'
import TwoFactorProtectedDialog from './TwoFactorProtectedDialog.vue'
import TwoFactorSetupDialog from './TwoFactorSetupDialog.vue'

/**
 * « Sécurité » (SPEC §8.8): two-factor authentication by an authenticator
 * app, with recovery codes. Online only: the secret and the codes live on
 * the server, and are shown once by the dialogs.
 */
const { t } = useI18n()
const online = useOnline()
const { enabled, setup, confirm, regenerate, disable } = useTwoFactorSettings()
const settingUp = ref(false)
const regenerating = ref(false)
const disabling = ref(false)

/** Turning it off gives no recovery codes to show: its dialog just closes. */
async function turnOff(input: TwoFactorProtectedInput): Promise<null> {
  await disable(input)
  return null
}
</script>

<template>
  <SettingsSection :title="t('settings.security.title')" :description="t('settings.security.description')">
    <div class="flex flex-col gap-3" data-testid="security-section">
      <h3 class="text-sm font-semibold text-cocoa">{{ t('settings.security.twoFactor.title') }}</h3>
      <p class="text-sm text-cocoa-soft">{{ t('settings.security.twoFactor.explanation') }}</p>
      <p class="flex items-center gap-2 text-sm font-semibold text-cocoa" data-testid="two-factor-status">
        <component :is="enabled ? ShieldCheck : ShieldOff" class="size-4 shrink-0" aria-hidden="true" />
        {{ enabled ? t('settings.security.twoFactor.on') : t('settings.security.twoFactor.off') }}
      </p>
      <BaseAlert v-if="!online">{{ t('settings.security.offline') }}</BaseAlert>
      <div v-else class="flex flex-wrap gap-2">
        <template v-if="enabled">
          <BaseButton variant="secondary" @click="regenerating = true">
            {{ t('settings.security.twoFactor.newCodes') }}
          </BaseButton>
          <BaseButton variant="secondary" @click="disabling = true">
            {{ t('settings.security.twoFactor.disable') }}
          </BaseButton>
        </template>
        <BaseButton v-else @click="settingUp = true">{{
          t('settings.security.twoFactor.enable')
        }}</BaseButton>
      </div>
    </div>
    <TwoFactorSetupDialog v-model:open="settingUp" :setup="setup" :confirm="confirm" />
    <TwoFactorProtectedDialog
      v-model:open="regenerating"
      :title="t('settings.security.regenerate.title')"
      :intro="t('settings.security.regenerate.intro')"
      :submit-label="t('settings.security.regenerate.submit')"
      :action="regenerate"
    />
    <TwoFactorProtectedDialog
      v-model:open="disabling"
      :title="t('settings.security.disable.title')"
      :intro="t('settings.security.disable.intro')"
      :submit-label="t('settings.security.disable.submit')"
      :action="turnOff"
    />
  </SettingsSection>
</template>
