<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { TwoFactorCodeMode } from '@/helpers/two_factor'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'

interface Props {
  /** Whether a recovery code may be typed instead (not at enrolment: there is none yet). */
  allowRecovery?: boolean
}

/**
 * Field of a two-factor code: the 6 digits of the authenticator app (numeric
 * keyboard, one-time-code autofill) or, on request, a recovery code.
 */
const props = withDefaults(defineProps<Props>(), { allowRecovery: true })
const mode = defineModel<TwoFactorCodeMode>('mode', { required: true })
const text = defineModel<string>({ required: true })
const { t } = useI18n()
const field = ref<InstanceType<typeof BaseTextField> | null>(null)

const isRecovery = computed(() => mode.value === 'recovery')

function focus(): void {
  field.value?.focus()
}

/** After a refusal: the focus is back in the field, and the next code typed replaces this one. */
function askAgain(): void {
  field.value?.focus()
  field.value?.select()
}

/** The other kind of code starts empty, with the focus back in the field. */
async function toggle(): Promise<void> {
  mode.value = isRecovery.value ? 'code' : 'recovery'
  text.value = ''
  await nextTick()
  focus()
}

defineExpose({ focus, askAgain })
</script>

<template>
  <div class="flex flex-col gap-2">
    <BaseTextField
      ref="field"
      v-model="text"
      :label="isRecovery ? t('auth.twoFactor.recoveryCode') : t('auth.twoFactor.code')"
      :hint="isRecovery ? t('auth.twoFactor.recoveryCodeHint') : undefined"
      :inputmode="isRecovery ? 'text' : 'numeric'"
      :autocomplete="isRecovery ? 'off' : 'one-time-code'"
      required
    />
    <BaseButton v-if="props.allowRecovery" variant="secondary" class="self-start" @click="toggle">
      {{ isRecovery ? t('auth.twoFactor.useCode') : t('auth.twoFactor.useRecovery') }}
    </BaseButton>
  </div>
</template>
