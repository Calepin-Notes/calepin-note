<script setup lang="ts">
import { reactive } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useFieldErrors } from '@/composables/useFieldErrors'
import { safeRedirect } from '@/helpers/redirect'
import AuthLayout from '@/components/auth/AuthLayout.vue'
import BaseLink from '@/components/base/BaseLink.vue'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const { pending, errorKey, fieldErrors, submit } = useFormSubmit()
const fieldError = useFieldErrors(fieldErrors)

const form = reactive({ email: '', password: '' })

async function onSubmit() {
  const ok = await submit(() => auth.login(form))
  if (ok) {
    await router.push(safeRedirect(route.query.redirect))
  }
}
</script>

<template>
  <AuthLayout :title="t('auth.login.title')">
    <form class="flex flex-col gap-4" novalidate @submit.prevent="onSubmit">
      <AuthFormError :message-key="errorKey" />
      <BaseTextField
        v-model="form.email"
        :label="t('auth.fields.email')"
        type="email"
        autocomplete="email"
        required
        :error="fieldError('email')"
      />
      <BaseTextField
        v-model="form.password"
        :label="t('auth.fields.password')"
        type="password"
        autocomplete="current-password"
        required
        :error="fieldError('password')"
      />
      <BaseButton type="submit" block :loading="pending">{{ t('auth.login.submit') }}</BaseButton>
    </form>
    <div class="mt-6 flex flex-col gap-2 text-sm">
      <BaseLink :to="{ name: 'forgot-password' }">{{ t('auth.login.forgot') }}</BaseLink>
      <p class="text-cocoa-soft">
        {{ t('auth.login.noAccount') }}
        <BaseLink :to="{ name: 'register' }">{{ t('auth.login.toRegister') }}</BaseLink>
      </p>
    </div>
  </AuthLayout>
</template>
