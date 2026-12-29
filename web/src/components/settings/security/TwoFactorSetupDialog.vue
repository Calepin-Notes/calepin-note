<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { twoFactorErrorCodes, type TwoFactorSetupResponse } from '@calepin/shared'
import { useFieldErrors } from '@/composables/useFieldErrors'
import { useAskAgain } from '@/composables/useAskAgain'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useTwoFactorCode } from '@/composables/useTwoFactorCode'
import { securityErrorKey } from '@/helpers/two_factor'
import { LazyTwoFactorQrCode } from '@/components/lazy'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import TwoFactorCodeField from '@/components/auth/TwoFactorCodeField.vue'
import CopyableValue from '../agents/CopyableValue.vue'
import RecoveryCodesPanel from './RecoveryCodesPanel.vue'

interface Props {
  setup: (password: string) => Promise<TwoFactorSetupResponse>
  confirm: (code: string) => Promise<string[]>
}

/**
 * Turns two-factor authentication on in three steps: the password, the
 * secret to scan (or type) with a first code, then the recovery codes,
 * shown once. Closing before the code is accepted turns nothing on; the
 * secret and the codes are forgotten with the dialog. While a request is
 * away the dialog cannot be closed (its answer may be the codes, given
 * once), and the codes only leave with « I saved them ».
 */
const props = defineProps<Props>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const submission = useFormSubmit()
const { pending, errorKey, fieldErrors, submit } = submission
const fieldError = useFieldErrors(fieldErrors)
const code = useTwoFactorCode()
const { mode: codeMode, text: codeText } = code

const password = ref('')
const enrolment = ref<TwoFactorSetupResponse | null>(null)
const recoveryCodes = ref<string[] | null>(null)
const passwordField = ref<InstanceType<typeof BaseTextField> | null>(null)
const codeField = ref<InstanceType<typeof TwoFactorCodeField> | null>(null)
const codesPanel = ref<InstanceType<typeof RecoveryCodesPanel> | null>(null)

const shownError = computed(() => securityErrorKey(errorKey.value))
const locked = computed(() => pending.value || recoveryCodes.value !== null)
const setupExpiredKey = `common.errors.${twoFactorErrorCodes.setupExpired}`

watch(open, (isOpen) => {
  if (isOpen) return
  password.value = ''
  enrolment.value = null
  recoveryCodes.value = null
  code.reset()
  errorKey.value = null
  fieldErrors.value = {}
})

const askPasswordAgain = useAskAgain(submission, {
  fields: { password: passwordField },
  otherwise: 'password',
})

async function start() {
  const ok = await submit(async () => {
    enrolment.value = await props.setup(password.value)
  })
  if (!ok) return askPasswordAgain()
  password.value = ''
  await nextTick()
  codeField.value?.focus()
}

async function turnOn() {
  const body = code.input.value
  if (!body?.code) {
    errorKey.value = code.malformedKey.value
    codeField.value?.askAgain()
    return
  }
  const typed = body.code
  const ok = await submit(async () => {
    recoveryCodes.value = await props.confirm(typed)
  })
  if (!ok) return askAgain()
  enrolment.value = null
  await nextTick()
  codesPanel.value?.focus()
}

/**
 * The code is asked again. When the server no longer waits for this secret:
 * back to the password, its QR code gone.
 */
async function askAgain() {
  if (errorKey.value !== setupExpiredKey) return codeField.value?.askAgain()
  enrolment.value = null
  code.reset()
  await nextTick()
  passwordField.value?.focus()
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('settings.security.setup.title')" :locked="locked">
    <BaseAlert v-if="shownError" tone="error">{{ t(shownError) }}</BaseAlert>
    <template v-if="recoveryCodes">
      <p class="text-sm font-semibold text-cocoa">{{ t('settings.security.codes.enabled') }}</p>
      <RecoveryCodesPanel ref="codesPanel" :codes="recoveryCodes" />
    </template>
    <div v-else-if="enrolment" class="flex flex-col gap-3" data-testid="two-factor-enrolment">
      <p class="text-sm text-cocoa-soft">{{ t('settings.security.setup.scanIntro') }}</p>
      <div class="flex min-h-56 flex-col justify-center">
        <LazyTwoFactorQrCode :value="enrolment.otpauthUrl" :label="t('settings.security.setup.qrAlt')" />
      </div>
      <CopyableValue :label="t('settings.security.setup.key')" :value="enrolment.secret" kind="setupKey" />
      <TwoFactorCodeField
        ref="codeField"
        v-model="codeText"
        v-model:mode="codeMode"
        :allow-recovery="false"
      />
    </div>
    <template v-else>
      <p class="text-sm text-cocoa-soft">{{ t('settings.security.setup.passwordIntro') }}</p>
      <BaseTextField
        ref="passwordField"
        v-model="password"
        :label="t('auth.fields.password')"
        type="password"
        autocomplete="current-password"
        required
        :error="fieldError('password')"
      />
    </template>
    <template #actions>
      <BaseButton v-if="recoveryCodes" @click="open = false">
        {{ t('settings.security.codes.saved') }}
      </BaseButton>
      <template v-else>
        <BaseButton variant="secondary" :disabled="pending" @click="open = false">
          {{ t('notes.confirm.cancel') }}
        </BaseButton>
        <BaseButton v-if="enrolment" type="submit" :loading="pending" @click="turnOn">
          {{ t('settings.security.setup.confirm') }}
        </BaseButton>
        <BaseButton v-else type="submit" :loading="pending" :disabled="!password" @click="start">
          {{ t('settings.security.setup.continue') }}
        </BaseButton>
      </template>
    </template>
  </BaseDialog>
</template>
