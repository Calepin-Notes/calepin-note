<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { passwordRules } from '@calepin/shared'
import { useAuthStore } from '@/stores/auth'
import { useAskAgain } from '@/composables/useAskAgain'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useFieldErrors } from '@/composables/useFieldErrors'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'

/**
 * Changes the password, proven by the current one, with the sign-up rules.
 * The server signs the other sessions out; this one stays open.
 */
const { t } = useI18n()
const auth = useAuthStore()
const submission = useFormSubmit()
const { pending, errorKey, fieldErrors, submit } = submission
const fieldError = useFieldErrors(fieldErrors)
const currentField = ref<InstanceType<typeof BaseTextField> | null>(null)
const newField = ref<InstanceType<typeof BaseTextField> | null>(null)
const askAgain = useAskAgain(submission, {
  fields: { currentPassword: currentField, password: newField },
  otherwise: 'currentPassword',
})

const currentPassword = ref('')
const password = ref('')
const done = ref(false)

async function onSubmit() {
  done.value = false
  const ok = await submit(() =>
    auth.changePassword({ currentPassword: currentPassword.value, password: password.value })
  )
  currentPassword.value = ''
  if (!ok) return askAgain()
  password.value = ''
  done.value = true
}
</script>

<template>
  <form class="flex flex-col gap-3" novalidate data-testid="password-change-form" @submit.prevent="onSubmit">
    <h3 class="text-sm font-semibold text-cocoa">{{ t('settings.account.password.title') }}</h3>
    <BaseAlert v-if="done">{{ t('settings.account.password.done') }}</BaseAlert>
    <AuthFormError :message-key="errorKey" />
    <BaseTextField
      ref="currentField"
      v-model="currentPassword"
      :label="t('settings.account.password.currentPassword')"
      type="password"
      autocomplete="current-password"
      required
      :error="fieldError('currentPassword')"
    />
    <BaseTextField
      ref="newField"
      v-model="password"
      :label="t('settings.account.password.newLabel')"
      type="password"
      autocomplete="new-password"
      required
      :hint="t('auth.fields.passwordHint', { min: passwordRules.minLength })"
      :error="fieldError('password')"
    />
    <div>
      <BaseButton type="submit" :loading="pending" :disabled="!currentPassword || !password">
        {{ t('settings.account.password.submit') }}
      </BaseButton>
    </div>
  </form>
</template>
