<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { brand } from '@calepin/shared/brand'
import { slugFromRoute } from '@/helpers/shared_notes'
import { siteHref } from '@/helpers/site_link'
import { mainContentId } from '@/helpers/skip_link'
import { useAppLocale } from '@/composables/useAppLocale'
import { useDateFormat } from '@/composables/useDateFormat'
import { useNoIndexPage } from '@/composables/useNoIndexPage'
import { usePublicSharedNote } from '@/composables/usePublicSharedNote'
import BaseButton from '@/components/base/BaseButton.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
import LocaleSwitcher from '@/components/base/LocaleSwitcher.vue'
import SkipLink from '@/components/base/SkipLink.vue'
import { LazySharedNoteBody } from '@/components/lazy'

/**
 * Public page of a shared note (SPEC §8.8, `/s/:slug`), for anyone who has
 * the link, signed in or not. It stands outside the account: no session
 * store, no local database, no sync; only the public API of the link. The
 * language kept on the device (English at first), the system theme, and
 * nothing a search engine may list.
 */
const route = useRoute()
const { t } = useI18n()
const locale = useAppLocale()
const { format } = useDateFormat()
const slug = computed(() => slugFromRoute(route.params.slug))
const { state, note, load } = usePublicSharedNote(slug)

const title = computed(() => (note.value ? note.value.title.trim() || t('share.public.untitled') : null))
const isEmpty = computed(() => (note.value?.body ?? '').trim() === '')
const problem = computed(() => (state.value === 'notFound' || state.value === 'network' ? state.value : null))
const problemKeys = {
  notFound: { title: 'share.public.notFoundTitle', body: 'share.public.notFoundBody' },
  network: { title: 'share.public.errorTitle', body: 'share.public.errorBody' },
} as const

/** The product's name goes with the note's: this page is often the first a reader sees of it. */
const documentTitle = computed(() => {
  const shown = state.value === 'notFound' ? t('share.public.notFoundTitle') : title.value
  return shown === null ? null : `${shown} · ${brand.name}`
})
useNoIndexPage(documentTitle)
</script>

<template>
  <SkipLink />
  <div class="flex min-h-dvh flex-col" data-testid="shared-note-page" :data-state="state">
    <main :id="mainContentId" tabindex="-1" class="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
      <p v-if="state === 'loading'" role="status" class="text-cocoa-soft">{{ t('share.public.loading') }}</p>
      <article v-else-if="note && slug" class="flex flex-col gap-2">
        <h1 class="font-display text-3xl font-bold wrap-anywhere" data-testid="shared-note-title">
          {{ title }}
        </h1>
        <p class="text-xs text-cocoa-soft">
          <time :datetime="note.updated_at">{{
            t('share.public.updated', { date: format(note.updated_at, 'dateTime') })
          }}</time>
        </p>
        <p v-if="isEmpty" class="text-cocoa-soft">{{ t('share.public.empty') }}</p>
        <!-- A reading size, larger than the app's. Full width: its auto margins would otherwise size it by its longest line in this flex column. -->
        <LazySharedNoteBody v-else class="w-full text-base" :source="note.body" :slug="slug" />
      </article>
      <section
        v-else-if="problem"
        class="flex flex-col items-start gap-3"
        :data-testid="`shared-note-${problem}`"
      >
        <h1 class="font-display text-2xl font-bold">{{ t(problemKeys[problem].title) }}</h1>
        <p class="text-cocoa-soft">{{ t(problemKeys[problem].body) }}</p>
        <BaseButton v-if="problem === 'network'" @click="load">{{ t('share.public.retry') }}</BaseButton>
      </section>
    </main>
    <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-outline px-4 py-3">
      <a
        :href="siteHref(locale)"
        class="flex items-center gap-2 text-xs text-cocoa-soft hover:text-cocoa pointer-coarse:min-h-11"
      >
        <BrandLogo compact />
        <span class="underline underline-offset-2">{{ t('share.public.footer', { name: brand.name }) }}</span>
      </a>
      <LocaleSwitcher />
    </footer>
  </div>
</template>
