<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { colors } from '@calepin/shared/brand'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseLink from '@/components/base/BaseLink.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
import LocaleSwitcher from '@/components/base/LocaleSwitcher.vue'

/**
 * Development catalogue of the base components (route /design-system).
 */
const { t } = useI18n()
const sample = ref('')
</script>

<template>
  <main class="mx-auto flex max-w-4xl flex-col gap-10 p-6">
    <header class="flex items-center justify-between">
      <h1 class="text-4xl font-extrabold">{{ t('design.title') }}</h1>
      <LocaleSwitcher />
    </header>
    <div class="flex items-center gap-6"><BrandLogo /><BrandLogo compact /></div>

    <section class="flex flex-col gap-4">
      <h2 class="text-2xl font-extrabold">{{ t('design.colors') }}</h2>
      <ul class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <li v-for="(hex, token) in colors" :key="token" class="flex items-center gap-3">
          <span class="size-10 rounded-tile border-2 border-outline" :style="{ backgroundColor: hex }" />
          <span class="font-mono text-xs">{{ token }}</span>
        </li>
      </ul>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-2xl font-extrabold">{{ t('design.buttons') }}</h2>
      <div class="flex flex-wrap gap-3">
        <BaseButton>{{ t('design.primary') }}</BaseButton>
        <BaseButton variant="secondary">{{ t('design.secondary') }}</BaseButton>
        <BaseButton loading>{{ t('design.primary') }}</BaseButton>
        <BaseButton disabled>{{ t('design.disabled') }}</BaseButton>
        <BaseLink to="/design-system">{{ t('design.secondary') }}</BaseLink>
      </div>
    </section>

    <section class="flex max-w-md flex-col gap-4">
      <h2 class="text-2xl font-extrabold">{{ t('design.fields') }}</h2>
      <BaseTextField v-model="sample" :label="t('design.sampleLabel')" :hint="t('design.sampleHint')" />
      <BaseTextField v-model="sample" :label="t('design.sampleLabel')" :error="t('design.sampleError')" />
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-2xl font-extrabold">{{ t('design.cards') }}</h2>
      <div class="grid gap-6 sm:grid-cols-2">
        <BaseCard>{{ t('design.cardBody') }}</BaseCard>
        <BaseCard selected>{{ t('design.cardBody') }}</BaseCard>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-2xl font-extrabold">{{ t('design.alerts') }}</h2>
      <BaseAlert>{{ t('design.info') }}</BaseAlert>
      <BaseAlert tone="error">{{ t('design.error') }}</BaseAlert>
    </section>
  </main>
</template>
