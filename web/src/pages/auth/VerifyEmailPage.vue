<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useFormSubmit } from '@/composables/useFormSubmit'
import AuthLayout from '@/components/auth/AuthLayout.vue'
import BaseLink from '@/components/base/BaseLink.vue'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseAlert from '@/components/base/BaseAlert.vue'

const { t } = useI18n()
const route = useRoute()
const auth = useAuthStore()
const { pending, errorKey, submit } = useFormSubmit()

const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const done = ref(false)
// The way on waits for the answer: leaving before it lands opens the app
// with a profile still unverified, past the theme step of the first entry.
const settled = ref(!token.value)

onMounted(async () => {
  if (token.value) {
    done.value = await submit(() => auth.verifyEmail(token.value))
    settled.value = true
  }
})
</script>

<template>
  <AuthLayout :title="t('auth.verify.title')">
    <BaseAlert v-if="!token" tone="error">{{ t('auth.verify.missingToken') }}</BaseAlert>
    <p v-else-if="pending" class="text-cocoa-soft">{{ t('auth.verify.pending') }}</p>
    <BaseAlert v-else-if="done">{{ t('auth.verify.done') }}</BaseAlert>
    <AuthFormError v-else :message-key="errorKey" />
    <p v-if="settled" class="mt-6 text-sm">
      <BaseLink :to="auth.isAuthenticated ? { name: 'home' } : { name: 'login' }">{{
        t('auth.verify.continue')
      }}</BaseLink>
    </p>
  </AuthLayout>
</template>
