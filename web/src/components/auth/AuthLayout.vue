<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { brand } from '@calepin/shared/brand'
import { isLocale } from '@/i18n'
import BaseCard from '@/components/base/BaseCard.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
import LocaleSwitcher from '@/components/base/LocaleSwitcher.vue'
import SkipLink from '@/components/base/SkipLink.vue'
import LegalLinks from '@/components/legal/LegalLinks.vue'
import { mainContentId } from '@/helpers/skip_link'

interface Props {
  title: string
}

const props = defineProps<Props>()
const { locale } = useI18n()
const tagline = computed(() => (isLocale(locale.value) ? brand.tagline[locale.value] : brand.tagline.en))
</script>

<template>
  <SkipLink />
  <main class="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-8">
    <div class="flex flex-col items-center gap-3 text-center">
      <BrandLogo />
      <p class="text-cocoa-soft">{{ tagline }}</p>
    </div>
    <BaseCard :id="mainContentId" tabindex="-1" class="w-full max-w-md">
      <h1 class="mb-4 text-xl font-semibold">{{ props.title }}</h1>
      <slot />
    </BaseCard>
    <LocaleSwitcher />
    <footer>
      <LegalLinks />
    </footer>
  </main>
</template>
