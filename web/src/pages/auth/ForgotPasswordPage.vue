<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { authApi } from '@/api/auth'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useFieldErrors } from '@/composables/useFieldErrors'
import AuthLayout from '@/components/auth/AuthLayout.vue'
import BaseLink from '@/components/base/BaseLink.vue'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'

const { t } = useI18n()
const { pending, errorKey, fieldErrors, submit } = useFormSubmit()
const fieldError = useFieldErrors(fieldErrors)

const email = ref('')
const sent = ref(false)

async function onSubmit() {
  sent.value = await submit(async () => {
    await authApi.forgotPassword({ email: email.value })
  })
}
</script>

<template>
  <AuthLayout :title="t('auth.forgot.title')">
    <BaseAlert v-if="sent">{{ t('auth.forgot.sent') }}</BaseAlert>
    <form v-else class="flex flex-col gap-3" novalidate @submit.prevent="onSubmit">
      <p class="text-cocoa-soft">{{ t('auth.forgot.intro') }}</p>
      <AuthFormError :message-key="errorKey" />
      <BaseTextField
        v-model="email"
        :label="t('auth.fields.email')"
        type="email"
        autocomplete="email"
        required
        :error="fieldError('email')"
      />
      <BaseButton type="submit" block :loading="pending">{{ t('auth.forgot.submit') }}</BaseButton>
    </form>
    <p class="mt-6 text-sm">
      <BaseLink :to="{ name: 'login' }">{{ t('auth.forgot.back') }}</BaseLink>
    </p>
  </AuthLayout>
</template>
