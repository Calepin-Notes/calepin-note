<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { passwordRules } from '@calepin/shared'
import { authApi } from '@/api/auth'
import { useAskAgain } from '@/composables/useAskAgain'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useFieldErrors } from '@/composables/useFieldErrors'
import AuthLayout from '@/components/auth/AuthLayout.vue'
import BaseLink from '@/components/base/BaseLink.vue'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'

const { t } = useI18n()
const route = useRoute()
const submission = useFormSubmit()
const { pending, errorKey, fieldErrors, submit } = submission
const fieldError = useFieldErrors(fieldErrors)
const passwordField = ref<InstanceType<typeof BaseTextField> | null>(null)
const askAgain = useAskAgain(submission, { fields: { password: passwordField }, otherwise: 'password' })

const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const password = ref('')
const done = ref(false)

async function onSubmit() {
  done.value = await submit(async () => {
    await authApi.resetPassword({ token: token.value, password: password.value })
  })
  if (!done.value) askAgain()
}
</script>

<template>
  <AuthLayout :title="t('auth.reset.title')">
    <template v-if="!token">
      <BaseAlert tone="error">{{ t('auth.reset.missingToken') }}</BaseAlert>
      <p class="mt-6 text-sm">
        <BaseLink :to="{ name: 'forgot-password' }">{{ t('auth.reset.askAgain') }}</BaseLink>
      </p>
    </template>
    <template v-else-if="done">
      <BaseAlert>{{ t('auth.reset.done') }}</BaseAlert>
      <p class="mt-6 text-sm">
        <BaseLink :to="{ name: 'login' }">{{ t('auth.reset.toLogin') }}</BaseLink>
      </p>
    </template>
    <form v-else class="flex flex-col gap-3" novalidate @submit.prevent="onSubmit">
      <AuthFormError :message-key="errorKey" />
      <BaseTextField
        ref="passwordField"
        v-model="password"
        :label="t('auth.fields.newPassword')"
        type="password"
        autocomplete="new-password"
        required
        :hint="t('auth.fields.passwordHint', { min: passwordRules.minLength })"
        :error="fieldError('password')"
      />
      <BaseButton type="submit" block :loading="pending">{{ t('auth.reset.submit') }}</BaseButton>
    </form>
  </AuthLayout>
</template>
