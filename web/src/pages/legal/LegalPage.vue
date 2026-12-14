<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'
import { isLocale, setLocale } from '@/i18n'
import { mainContentId } from '@/helpers/skip_link'
import { useLegalDocument } from '@/composables/useLegalDocument'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseLink from '@/components/base/BaseLink.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
import LocaleSwitcher from '@/components/base/LocaleSwitcher.vue'
import SkipLink from '@/components/base/SkipLink.vue'
import LegalDocumentBody from '@/components/legal/LegalDocumentBody.vue'
import LegalLinks from '@/components/legal/LegalLinks.vue'

/**
 * A legal page (SPEC §9, `/legal/:page`): terms, privacy policy or legal
 * notice, for anyone, signed in or not. Its text is provisional and says
 * so; it is written in Markdown per language (`web/src/legal/`).
 */
const route = useRoute()
const { t, locale } = useI18n()
const page = computed(() => (typeof route.params.page === 'string' ? route.params.page : ''))
const { state, document, load } = useLegalDocument(page)
const otherLanguage = computed(() => document.value !== null && document.value.locale !== locale.value)

// Signed out, no account sets it: the document speaks the detected language.
onMounted(() => {
  if (isLocale(locale.value)) setLocale(locale.value)
})
</script>

<template>
  <SkipLink />
  <div class="flex min-h-dvh flex-col" data-testid="legal-page" :data-state="state">
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-outline px-4 py-3">
      <BrandLogo compact />
      <BaseLink :to="{ path: '/' }" class="inline-flex items-center gap-1 text-sm">
        <ArrowLeft class="size-4" aria-hidden="true" />
        {{ t('legal.back') }}
      </BaseLink>
    </header>
    <main
      :id="mainContentId"
      tabindex="-1"
      class="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-8"
    >
      <p v-if="state === 'loading'" role="status" class="text-cocoa-soft">{{ t('legal.loading') }}</p>
      <template v-else-if="state === 'ready' && document">
        <BaseAlert data-testid="legal-provisional">{{ t('legal.provisional') }}</BaseAlert>
        <BaseAlert v-if="otherLanguage">{{ t('legal.otherLanguage') }}</BaseAlert>
        <article :lang="document.locale">
          <LegalDocumentBody :source="document.source" />
        </article>
      </template>
      <section v-else class="flex flex-col items-start gap-3" :data-testid="`legal-${state}`">
        <h1 class="font-display text-2xl font-bold">
          {{ t(state === 'notFound' ? 'legal.notFoundTitle' : 'legal.errorTitle') }}
        </h1>
        <p class="text-cocoa-soft">
          {{ t(state === 'notFound' ? 'legal.notFoundBody' : 'legal.errorBody') }}
        </p>
        <BaseButton v-if="state === 'error'" @click="load">{{ t('legal.retry') }}</BaseButton>
      </section>
    </main>
    <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-outline px-4 py-3">
      <LegalLinks />
      <LocaleSwitcher />
    </footer>
  </div>
</template>
