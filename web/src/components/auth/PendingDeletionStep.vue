<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { accountDeletionErrorCodes } from '@calepin/shared'
import { useAuthStore } from '@/stores/auth'
import { useDateFormat } from '@/composables/useDateFormat'
import { useFormSubmit } from '@/composables/useFormSubmit'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseButton from '@/components/base/BaseButton.vue'

interface Props {
  /** ISO 8601 date-time at which the account is erased. */
  purgeAt: string
}

/**
 * Shown instead of a session when the credentials of a deleted account were
 * right (SPEC §9): when it will be erased, and « Cancel deletion », which
 * restores the account and signs in. `expired` when the server no longer
 * holds the sign-in (a few minutes): the password is asked again.
 */
const props = defineProps<Props>()
const emit = defineEmits<{ done: []; back: []; expired: [] }>()
const { t } = useI18n()
const { format } = useDateFormat()
const auth = useAuthStore()
const { pending, errorKey, submit } = useFormSubmit()
const restoreButton = ref<InstanceType<typeof BaseButton> | null>(null)

const expiredKey = `common.errors.${accountDeletionErrorCodes.restoreExpired}`

async function restore() {
  const ok = await submit(() => auth.restoreAccount())
  if (ok) return emit('done')
  if (errorKey.value === expiredKey) emit('expired')
}

function goBack() {
  auth.forgetPendingDeletion()
  emit('back')
}

onMounted(() => restoreButton.value?.$el?.focus?.())
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="pending-deletion-step">
    <p class="text-sm text-cocoa">
      {{ t('accountDeletion.pending.body', { date: format(props.purgeAt, 'dateLong') }) }}
    </p>
    <p class="text-sm text-cocoa-soft">{{ t('accountDeletion.pending.question') }}</p>
    <AuthFormError :message-key="errorKey" />
    <BaseButton ref="restoreButton" block :loading="pending" @click="restore">
      {{ t('accountDeletion.pending.restore') }}
    </BaseButton>
    <BaseButton variant="secondary" block :disabled="pending" @click="goBack">
      {{ t('accountDeletion.pending.back') }}
    </BaseButton>
  </div>
</template>
