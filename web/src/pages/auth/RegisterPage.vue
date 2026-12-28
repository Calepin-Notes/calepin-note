<script setup lang="ts">
import { reactive, ref } from 'vue'
import { I18nT, useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { passwordRules } from '@calepin/shared'
import { isLocale } from '@/i18n'
import { legalPath } from '@/legal/documents'
import { useAuthStore } from '@/stores/auth'
import { useAskAgain } from '@/composables/useAskAgain'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useFieldErrors } from '@/composables/useFieldErrors'
import AuthLayout from '@/components/auth/AuthLayout.vue'
import BaseLink from '@/components/base/BaseLink.vue'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'

const { t, locale } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const submission = useFormSubmit()
const { pending, errorKey, fieldErrors, submit } = submission
const fieldError = useFieldErrors(fieldErrors)
const emailField = ref<InstanceType<typeof BaseTextField> | null>(null)
const passwordField = ref<InstanceType<typeof BaseTextField> | null>(null)
const askAgain = useAskAgain(submission, {
  fields: { email: emailField, password: passwordField },
  codes: { E_EMAIL_TAKEN: 'email' },
  otherwise: 'password',
})

const form = reactive({ email: '', password: '' })

async function onSubmit() {
  const ok = await submit(() =>
    auth.register({ ...form, locale: isLocale(locale.value) ? locale.value : undefined })
  )
  if (!ok) return askAgain()
  await router.push({ name: 'home' })
}
</script>

<template>
  <AuthLayout :title="t('auth.register.title')">
    <form class="flex flex-col gap-3" novalidate @submit.prevent="onSubmit">
      <AuthFormError :message-key="errorKey" />
      <BaseTextField
        ref="emailField"
        v-model="form.email"
        :label="t('auth.fields.email')"
        type="email"
        autocomplete="email"
        required
        :error="fieldError('email')"
      />
      <BaseTextField
        ref="passwordField"
        v-model="form.password"
        :label="t('auth.fields.password')"
        type="password"
        autocomplete="new-password"
        required
        :hint="t('auth.fields.passwordHint', { min: passwordRules.minLength })"
        :error="fieldError('password')"
      />
      <I18nT
        keypath="legal.consent.text"
        tag="p"
        scope="global"
        class="text-sm text-cocoa-soft"
        data-testid="register-consent"
      >
        <template #terms>
          <BaseLink :to="legalPath('terms')">{{ t('legal.consent.terms') }}</BaseLink>
        </template>
        <template #privacy>
          <BaseLink :to="legalPath('privacy')">{{ t('legal.consent.privacy') }}</BaseLink>
        </template>
      </I18nT>
      <BaseButton type="submit" block :loading="pending">{{ t('auth.register.submit') }}</BaseButton>
    </form>
    <p class="mt-6 text-sm text-cocoa-soft">
      {{ t('auth.register.hasAccount') }}
      <BaseLink :to="{ name: 'login' }">{{ t('auth.register.toLogin') }}</BaseLink>
    </p>
  </AuthLayout>
</template>
