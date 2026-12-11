<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TwoFactorSetupResponse } from '@calepin/shared'
import { useFieldErrors } from '@/composables/useFieldErrors'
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
 * secret and the codes are forgotten with the dialog.
 */
const props = defineProps<Props>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const { pending, errorKey, fieldErrors, submit } = useFormSubmit()
const fieldError = useFieldErrors(fieldErrors)
const code = useTwoFactorCode()
const { mode: codeMode, text: codeText } = code

const password = ref('')
const enrolment = ref<TwoFactorSetupResponse | null>(null)
const recoveryCodes = ref<string[] | null>(null)
const codeField = ref<InstanceType<typeof TwoFactorCodeField> | null>(null)
const codesPanel = ref<InstanceType<typeof RecoveryCodesPanel> | null>(null)

const shownError = computed(() => securityErrorKey(errorKey.value))

watch(open, (isOpen) => {
  if (isOpen) return
  password.value = ''
  enrolment.value = null
  recoveryCodes.value = null
  code.reset()
  errorKey.value = null
  fieldErrors.value = {}
})

async function start() {
  const ok = await submit(async () => {
    enrolment.value = await props.setup(password.value)
  })
  if (!ok) return
  password.value = ''
  await nextTick()
  codeField.value?.focus()
}

async function turnOn() {
  const body = code.input.value
  if (!body?.code) {
    errorKey.value = code.malformedKey.value
    return
  }
  const typed = body.code
  const ok = await submit(async () => {
    recoveryCodes.value = await props.confirm(typed)
  })
  if (!ok) return
  enrolment.value = null
  await nextTick()
  codesPanel.value?.focus()
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('settings.security.setup.title')">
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
        <BaseButton variant="secondary" @click="open = false">{{ t('notes.confirm.cancel') }}</BaseButton>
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
