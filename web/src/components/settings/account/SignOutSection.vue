<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { LogOut } from 'lucide-vue-next'
import { useSignOut } from '@/composables/useSignOut'
import BaseButton from '@/components/base/BaseButton.vue'
import SettingsSection from '../SettingsSection.vue'

/** Signing out of this device; the layout's dialog asks what becomes of the local notes. */
const { t } = useI18n()
const signOut = useSignOut()
</script>

<template>
  <SettingsSection :title="t('settings.signOut.title')" :description="t('settings.signOut.description')">
    <BaseButton variant="secondary" class="self-start" data-testid="settings-sign-out" @click="signOut">
      <LogOut class="size-4" aria-hidden="true" />
      {{ t('auth.logout') }}
    </BaseButton>
  </SettingsSection>
</template>
