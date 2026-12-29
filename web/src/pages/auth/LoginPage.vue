<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { accountDeletionErrorCodes, twoFactorErrorCodes } from '@calepin/shared'
import { useRoute, useRouter } from 'vue-router'
import { type SignInOutcome, useAuthStore } from '@/stores/auth'
import { useAskAgain } from '@/composables/useAskAgain'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useFieldErrors } from '@/composables/useFieldErrors'
import { safeRedirect } from '@/helpers/redirect'
import { deletedAccountQueryKey, purgeDateFromQuery } from '@/helpers/account_deletion'
import { useDateFormat } from '@/composables/useDateFormat'
import BaseAlert from '@/components/base/BaseAlert.vue'
import PendingDeletionStep from '@/components/auth/PendingDeletionStep.vue'
import AuthLayout from '@/components/auth/AuthLayout.vue'
import BaseLink from '@/components/base/BaseLink.vue'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import TwoFactorStep from '@/components/auth/TwoFactorStep.vue'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const submission = useFormSubmit()
const { pending, errorKey, fieldErrors, submit } = submission
const fieldError = useFieldErrors(fieldErrors)
const emailField = ref<InstanceType<typeof BaseTextField> | null>(null)
const passwordField = ref<InstanceType<typeof BaseTextField> | null>(null)
const askAgain = useAskAgain(submission, {
  fields: { email: emailField, password: passwordField },
  otherwise: 'password',
})

const { format } = useDateFormat()

const form = reactive({ email: '', password: '' })
/**
 * An account with two-factor authentication passes a second step, shown in
 * place; a deleted account gets the offer to cancel its deletion.
 */
const step = ref<'password' | 'two-factor' | 'pending-deletion'>('password')
/** Purge date of the deleted account whose sign-in was refused (kept while the step shows). */
const pendingPurgeAt = ref<string | null>(null)
/** Purge date of the account just deleted from the settings (sign-in page notice). */
const deletedPurgeAt = computed(() => purgeDateFromQuery(route.query[deletedAccountQueryKey]))

function enterApp() {
  return router.push(safeRedirect(route.query.redirect))
}

async function onSubmit() {
  let outcome = 'signed-in' as SignInOutcome
  const ok = await submit(async () => {
    outcome = await auth.login(form)
  })
  if (!ok) return askAgain()
  if (outcome === 'signed-in') return enterApp()
  // The password did its part: it is not kept while the code is typed.
  form.password = ''
  if (outcome === 'pending-deletion') return showPendingDeletion()
  step.value = outcome
}

/** The account is deleted: no session, the offer to cancel is shown in place. */
function showPendingDeletion() {
  pendingPurgeAt.value = auth.pendingDeletion?.purgeAt ?? null
  step.value = pendingPurgeAt.value ? 'pending-deletion' : 'password'
}

/** Back to the password, with the reason when the server stopped waiting for the code. */
function backToPassword(expired: boolean) {
  step.value = 'password'
  errorKey.value = expired ? `common.errors.${twoFactorErrorCodes.challengeExpired}` : null
}

/** Back to the password once the server no longer holds the sign-in of the deleted account. */
function restoreExpired() {
  step.value = 'password'
  errorKey.value = `common.errors.${accountDeletionErrorCodes.restoreExpired}`
}
</script>

<template>
  <AuthLayout v-if="step === 'two-factor'" :title="t('auth.twoFactor.title')">
    <TwoFactorStep
      :email="form.email"
      @done="enterApp"
      @back="backToPassword(false)"
      @expired="backToPassword(true)"
      @pending-deletion="showPendingDeletion"
    />
  </AuthLayout>
  <AuthLayout
    v-else-if="step === 'pending-deletion' && pendingPurgeAt"
    :title="t('accountDeletion.pending.title')"
  >
    <PendingDeletionStep
      :purge-at="pendingPurgeAt"
      @done="enterApp"
      @back="backToPassword(false)"
      @expired="restoreExpired"
    />
  </AuthLayout>
  <AuthLayout v-else :title="t('auth.login.title')">
    <form class="flex flex-col gap-3" novalidate @submit.prevent="onSubmit">
      <BaseAlert v-if="deletedPurgeAt" data-testid="account-deleted-notice">
        {{ t('accountDeletion.deleted', { date: format(deletedPurgeAt, 'dateLong') }) }}
      </BaseAlert>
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
