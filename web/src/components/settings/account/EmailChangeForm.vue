<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAuthStore } from '@/stores/auth'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useFieldErrors } from '@/composables/useFieldErrors'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'

/**
 * Asks to move the account to another address, proven by the current
 * password. The address only changes once the link sent to it is opened.
 */
const { t } = useI18n()
const auth = useAuthStore()
const { pending, errorKey, fieldErrors, submit } = useFormSubmit()
const fieldError = useFieldErrors(fieldErrors)

const email = ref('')
const currentPassword = ref('')
const sentTo = ref<string | null>(null)

async function onSubmit() {
  const requested = email.value.trim()
  sentTo.value = null
  const ok = await submit(() => auth.requestEmailChange({ email: requested, currentPassword: currentPassword.value }))
  currentPassword.value = ''
  if (!ok) return
  email.value = ''
  sentTo.value = requested
}
</script>

<template>
  <form class="flex flex-col gap-3" novalidate data-testid="email-change-form" @submit.prevent="onSubmit">
    <h3 class="text-sm font-semibold text-cocoa">{{ t('settings.account.email.title') }}</h3>
    <p class="text-sm text-cocoa-soft">{{ t('settings.account.email.current', { email: auth.user?.email ?? '' }) }}</p>
    <BaseAlert v-if="sentTo">{{ t('settings.account.email.sent', { email: sentTo }) }}</BaseAlert>
    <AuthFormError :message-key="errorKey" />
    <BaseTextField
      v-model="email"
      :label="t('settings.account.email.newLabel')"
      type="email"
      autocomplete="email"
      required
      :error="fieldError('email')"
    />
    <BaseTextField
      v-model="currentPassword"
      :label="t('settings.account.email.currentPassword')"
      type="password"
      autocomplete="current-password"
      required
      :error="fieldError('currentPassword')"
    />
    <div>
      <BaseButton type="submit" :loading="pending" :disabled="!email || !currentPassword">
        {{ t('settings.account.email.submit') }}
      </BaseButton>
    </div>
  </form>
</template>
