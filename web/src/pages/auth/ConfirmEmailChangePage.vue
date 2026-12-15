<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useFormSubmit } from '@/composables/useFormSubmit'
import AuthLayout from '@/components/auth/AuthLayout.vue'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseLink from '@/components/base/BaseLink.vue'

/**
 * Landing of the link sent to the new address of an e-mail change: opened
 * signed in or not, it switches the account to that address.
 */
const { t } = useI18n()
const route = useRoute()
const auth = useAuthStore()
const { pending, errorKey, submit } = useFormSubmit()

const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const done = ref(false)

onMounted(async () => {
  if (token.value) {
    done.value = await submit(() => auth.confirmEmailChange(token.value))
  }
})
</script>

<template>
  <AuthLayout :title="t('auth.emailChange.title')">
    <BaseAlert v-if="!token" tone="error">{{ t('auth.emailChange.missingToken') }}</BaseAlert>
    <p v-else-if="pending" class="text-cocoa-soft">{{ t('auth.emailChange.pending') }}</p>
    <BaseAlert v-else-if="done" data-testid="email-change-done">{{ t('auth.emailChange.done') }}</BaseAlert>
    <AuthFormError v-else :message-key="errorKey" />
    <p class="mt-6 text-sm">
      <BaseLink :to="auth.isAuthenticated ? { name: 'home' } : { name: 'login' }">{{
        t('auth.emailChange.continue')
      }}</BaseLink>
    </p>
  </AuthLayout>
</template>
