<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TwoFactorProtectedInput } from '@calepin/shared'
import { useFieldErrors } from '@/composables/useFieldErrors'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useTwoFactorCode } from '@/composables/useTwoFactorCode'
import { isPasswordRefused, securityErrorKey } from '@/helpers/two_factor'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import TwoFactorCodeField from '@/components/auth/TwoFactorCodeField.vue'
import RecoveryCodesPanel from './RecoveryCodesPanel.vue'

interface Props {
  title: string
  /** What the action does, told before it is confirmed. */
  intro: string
  submitLabel: string
  /**
   * The action, proven by the password and a code. New recovery codes it
   * answers are shown once before the dialog closes; with `null`, it closes.
   */
  action: (input: TwoFactorProtectedInput) => Promise<string[] | null>
}

/**
 * An action on an account that has two-factor authentication (new recovery
 * codes, turning it off): asks for the password and a code of the app or a
 * recovery code, and confirms what will happen. While the request is away
 * the dialog cannot be closed (its answer may be the new codes, given
 * once), and the codes only leave with « I saved them ».
 */
const props = defineProps<Props>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const { pending, errorKey, fieldErrors, submit } = useFormSubmit()
const fieldError = useFieldErrors(fieldErrors)
const code = useTwoFactorCode()
const { mode: codeMode, text: codeText } = code

const password = ref('')
const recoveryCodes = ref<string[] | null>(null)
const passwordField = ref<InstanceType<typeof BaseTextField> | null>(null)
const codeField = ref<InstanceType<typeof TwoFactorCodeField> | null>(null)
const codesPanel = ref<InstanceType<typeof RecoveryCodesPanel> | null>(null)

const shownError = computed(() => securityErrorKey(errorKey.value))
const locked = computed(() => pending.value || recoveryCodes.value !== null)

watch(open, (isOpen) => {
  if (isOpen) return
  password.value = ''
  recoveryCodes.value = null
  code.reset()
  errorKey.value = null
  fieldErrors.value = {}
})

/** After a refusal, the focus is in the field to correct, its text selected. */
function askAgain(): void {
  if (!isPasswordRefused(errorKey.value, fieldErrors.value)) return codeField.value?.askAgain()
  passwordField.value?.focus()
  passwordField.value?.select()
}

async function run() {
  const body = code.input.value
  if (!body) {
    errorKey.value = code.malformedKey.value
    return askAgain()
  }
  let created: string[] | null = null
  const ok = await submit(async () => {
    created = await props.action({ password: password.value, ...body })
  })
  if (!ok) return askAgain()
  if (!created) {
    open.value = false
    return
  }
  password.value = ''
  recoveryCodes.value = created
  await nextTick()
  codesPanel.value?.focus()
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="props.title" :locked="locked">
    <RecoveryCodesPanel v-if="recoveryCodes" ref="codesPanel" :codes="recoveryCodes" />
    <template v-else>
      <p class="text-sm text-cocoa-soft">{{ props.intro }}</p>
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
      <TwoFactorCodeField ref="codeField" v-model="codeText" v-model:mode="codeMode" />
    </template>
    <template #actions>
      <BaseButton v-if="recoveryCodes" @click="open = false">
        {{ t('settings.security.codes.saved') }}
      </BaseButton>
      <template v-else>
        <BaseButton variant="secondary" :disabled="pending" @click="open = false">
          {{ t('notes.confirm.cancel') }}
        </BaseButton>
        <BaseButton type="submit" :loading="pending" :disabled="!password" @click="run">
          {{ props.submitLabel }}
        </BaseButton>
      </template>
    </template>
  </BaseDialog>
</template>
