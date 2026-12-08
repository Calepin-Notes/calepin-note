<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { LogOut } from 'lucide-vue-next'
import { useAuthStore } from '@/stores/auth'
import { useFormSubmit } from '@/composables/useFormSubmit'
import AppShell from '@/components/app/AppShell.vue'
import EmailVerificationBanner from '@/components/app/EmailVerificationBanner.vue'
import AuthFormError from '@/components/auth/AuthFormError.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
import LocaleSwitcher from '@/components/base/LocaleSwitcher.vue'

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const { pending, errorKey, submit } = useFormSubmit()

async function logout() {
  if (await submit(() => auth.logout())) {
    await router.push({ name: 'login' })
  }
}
</script>

<template>
  <div v-if="auth.user" class="flex min-h-dvh flex-col gap-4 p-4">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <BrandLogo />
      <div class="flex flex-wrap items-center gap-4">
        <span class="text-sm text-cocoa-soft">{{ t('app.shell.signedInAs', { email: auth.user.email }) }}</span>
        <LocaleSwitcher />
        <BaseButton variant="secondary" :loading="pending" @click="logout">
          <LogOut class="size-4" aria-hidden="true" />
          {{ t('auth.logout') }}
        </BaseButton>
      </div>
    </header>
    <AuthFormError :message-key="errorKey" />
    <EmailVerificationBanner v-if="!auth.user.emailVerified" :email="auth.user.email" />
    <AppShell />
  </div>
</template>
