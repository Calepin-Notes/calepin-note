<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { defaultThemeFamily } from '@calepin/shared/brand'
import { useAuthStore } from '@/stores/auth'
import { useTheme } from '@/composables/useTheme'
import { mainContentId } from '@/helpers/skip_link'
import { safeRedirect } from '@/helpers/redirect'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
import LocaleSwitcher from '@/components/base/LocaleSwitcher.vue'
import SkipLink from '@/components/base/SkipLink.vue'
import ThemePicker from '@/components/theme/ThemePicker.vue'

/**
 * « Personnalisez » (SPEC §8.9): the theme step of the first entry into the
 * app, shown once per account. A card applies its theme at once; "Next"
 * keeps the choice, "Skip" goes back to Calepin following the system. Both
 * record on the account the theme kept and that the step was shown, then
 * open the page first asked for (`redirect`), the notes by default.
 */
const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const { family, setFamily, setPreference } = useTheme()

async function finish(): Promise<void> {
  auth.finishThemeStep(family.value)
  await router.replace(safeRedirect(route.query.redirect))
}

async function skip(): Promise<void> {
  setFamily(defaultThemeFamily)
  setPreference('system')
  await finish()
}
</script>

<template>
  <SkipLink />
  <main class="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-8">
    <BrandLogo />
    <BaseCard :id="mainContentId" tabindex="-1" class="w-full max-w-2xl" data-testid="welcome-step">
      <h1 class="text-xl font-semibold">{{ t('theme.welcome.title') }}</h1>
      <p class="mt-1 mb-4 text-sm text-cocoa-soft">{{ t('theme.welcome.description') }}</p>
      <ThemePicker />
      <div class="mt-6 flex flex-wrap justify-end gap-2">
        <BaseButton variant="secondary" @click="skip">{{ t('theme.welcome.skip') }}</BaseButton>
        <BaseButton @click="finish">{{ t('theme.welcome.next') }}</BaseButton>
      </div>
    </BaseCard>
    <LocaleSwitcher />
  </main>
</template>
