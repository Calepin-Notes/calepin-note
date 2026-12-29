<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { Trash2 } from 'lucide-vue-next'
import { accountDeletionGraceDays, type DeleteAccountInput } from '@calepin/shared'
import { useAuthStore } from '@/stores/auth'
import { useAccountDeletionStore } from '@/stores/account_deletion'
import { useFieldErrors } from '@/composables/useFieldErrors'
import { useAskAgain } from '@/composables/useAskAgain'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useOnline } from '@/composables/useOnline'
import { useTwoFactorCode } from '@/composables/useTwoFactorCode'
import { securityErrorKey } from '@/helpers/two_factor'
import { deletedAccountQueryKey } from '@/helpers/account_deletion'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import TwoFactorCodeField from '@/components/auth/TwoFactorCodeField.vue'
import BaseSection from '@/components/base/BaseSection.vue'

/**
 * « Supprimer le compte » (SPEC §9): an explicit two-step confirmation (what
 * is lost, then the password and, with two-factor on, a code). Once
 * deleted, the device is wiped and the sign-in page tells when the account
 * will be erased and how to cancel. Online only.
 */
const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const deletion = useAccountDeletionStore()
const online = useOnline()
const submission = useFormSubmit()
const { pending, errorKey, fieldErrors, submit } = submission
const fieldError = useFieldErrors(fieldErrors)
const code = useTwoFactorCode()
const { mode: codeMode, text: codeText } = code

const open = ref(false)
const step = ref<'warning' | 'credentials'>('warning')
const password = ref('')
const passwordField = ref<InstanceType<typeof BaseTextField> | null>(null)
const codeField = ref<InstanceType<typeof TwoFactorCodeField> | null>(null)
const twoFactorEnabled = computed(() => auth.user?.twoFactorEnabled ?? false)
const shownError = computed(() => securityErrorKey(errorKey.value))

watch(open, (isOpen) => {
  if (isOpen) return
  step.value = 'warning'
  password.value = ''
  code.reset()
  errorKey.value = null
  fieldErrors.value = {}
})

/** The body to send, or null when the code typed cannot be one (shown at once). */
function credentials(): DeleteAccountInput | null {
  if (!twoFactorEnabled.value) return { password: password.value }
  const body = code.input.value
  if (!body) {
    errorKey.value = code.malformedKey.value
    return null
  }
  return { password: password.value, ...body }
}

const askAgain = useAskAgain(submission, {
  fields: { password: passwordField, code: codeField },
  codes: { E_INVALID_CREDENTIALS: 'password' },
  otherwise: 'code',
})

async function confirmDeletion() {
  const input = credentials()
  if (!input) return askAgain()
  let purgeAt = ''
  const ok = await submit(async () => {
    purgeAt = await deletion.deleteAccount(input)
  })
  if (!ok) return askAgain()
  open.value = false
  await router.push({ name: 'login', query: { [deletedAccountQueryKey]: purgeAt } })
}
</script>

<template>
  <BaseSection
    :title="t('accountDeletion.section.title')"
    :description="t('accountDeletion.section.description')"
  >
    <div class="flex flex-col gap-3" data-testid="delete-account-section">
      <p class="text-sm text-ink-soft">{{ t('accountDeletion.section.explanation') }}</p>
      <p class="text-sm text-ink-soft">
        {{ t('accountDeletion.section.grace', { days: accountDeletionGraceDays }) }}
      </p>
      <BaseAlert v-if="!online">{{ t('accountDeletion.section.offline') }}</BaseAlert>
      <div v-else>
        <BaseButton variant="secondary" @click="open = true">
          <Trash2 class="size-4" aria-hidden="true" />
          {{ t('accountDeletion.section.open') }}
        </BaseButton>
      </div>
    </div>
    <BaseDialog v-model:open="open" :title="t('accountDeletion.dialog.title')" :locked="pending">
      <BaseAlert tone="error">
        {{
          t('accountDeletion.dialog.warning', {
            email: auth.user?.email ?? '',
            days: accountDeletionGraceDays,
          })
        }}
      </BaseAlert>
      <template v-if="step === 'credentials'">
        <p class="text-sm text-ink-soft">
          {{
            twoFactorEnabled
              ? t('accountDeletion.dialog.credentialsIntroTwoFactor')
              : t('accountDeletion.dialog.credentialsIntro')
          }}
        </p>
        <BaseAlert v-if="shownError" tone="error">{{ t(shownError) }}</BaseAlert>
        <BaseTextField
          ref="passwordField"
          v-model="password"
          :label="t('auth.fields.password')"
          type="password"
          autocomplete="current-password"
          required
          :error="fieldError('password')"
        />
        <TwoFactorCodeField
          v-if="twoFactorEnabled"
          ref="codeField"
          v-model="codeText"
          v-model:mode="codeMode"
        />
      </template>
      <template #actions>
        <BaseButton variant="secondary" :disabled="pending" @click="open = false">
          {{ t('accountDeletion.dialog.cancel') }}
        </BaseButton>
        <BaseButton v-if="step === 'warning'" @click="step = 'credentials'">
          {{ t('accountDeletion.dialog.understand') }}
        </BaseButton>
        <BaseButton
          v-else
          variant="danger"
          type="submit"
          :loading="pending"
          :disabled="!password"
          @click="confirmDeletion"
        >
          {{ t('accountDeletion.dialog.submit') }}
        </BaseButton>
      </template>
    </BaseDialog>
  </BaseSection>
</template>
