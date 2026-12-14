<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useOnline } from '@/composables/useOnline'
import BaseAlert from '@/components/base/BaseAlert.vue'
import SettingsSection from '../SettingsSection.vue'
import EmailChangeForm from './EmailChangeForm.vue'
import LanguageField from './LanguageField.vue'
import PasswordChangeForm from './PasswordChangeForm.vue'

/**
 * « Compte » (SPEC §9): the language, kept on the device until the server
 * records it, and the e-mail address and password, online only (the
 * current password is checked by the server).
 */
const { t } = useI18n()
const online = useOnline()
</script>

<template>
  <SettingsSection :title="t('settings.account.title')" :description="t('settings.account.description')">
    <div class="flex flex-col gap-6" data-testid="account-section">
      <LanguageField />
      <BaseAlert v-if="!online">{{ t('settings.account.offline') }}</BaseAlert>
      <template v-else>
        <EmailChangeForm />
        <PasswordChangeForm />
      </template>
    </div>
  </SettingsSection>
</template>
