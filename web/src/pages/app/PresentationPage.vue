<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDown, ChevronLeft, ChevronRight, X } from 'lucide-vue-next'
import { usePresentation } from '@/composables/usePresentation'
import { useSlideScroll } from '@/composables/useSlideScroll'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import PresentationSlide from '@/components/presentation/PresentationSlide.vue'

/**
 * Presentation mode of a note (SPEC §8.10, desktop app): the note as
 * slides cut at its headings, one at a time over the whole window, moved
 * with the arrow keys (or the buttons), Escape to go back. A slide taller
 * than the window keeps its text size and shows that it continues: faded
 * edges and a button; Down, Space and Page down go through it first.
 */
const { t } = useI18n()
const scroller = useTemplateRef<HTMLElement>('scroller')
const slideContent = useTemplateRef<HTMLElement>('slideContent')
const { edges, fade, scrollable, onKey, pageDown, toTop } = useSlideScroll(scroller, slideContent)
const { note, slides, index, slide, next, previous, exit, openNote } = usePresentation(onKey)
const title = computed(() => note.value?.title.trim() || t('notes.list.untitled'))
const total = computed(() => slides.value.length)
const position = computed(() => ({ current: index.value + 1, total: total.value }))

watch(index, toTop, { flush: 'post' })
</script>

<template>
  <div class="fixed inset-0 z-50 flex flex-col bg-surface text-ink p-safe-edge" data-testid="presentation">
    <main v-if="note === undefined" class="m-auto">
      <p class="text-ink-soft">{{ t('common.loading') }}</p>
    </main>
    <main v-else-if="note === null || total === 0" class="m-auto flex flex-col items-center gap-4">
      <h1 class="font-body font-normal text-ink-soft">
        {{ note === null ? t('presentation.missing') : t('presentation.empty') }}
      </h1>
      <BaseButton variant="secondary" @click="exit">{{ t('presentation.back') }}</BaseButton>
    </main>
    <template v-else>
      <!-- Outside `main`, whose changes are read out: the slides only. -->
      <h1 class="sr-only">{{ t('presentation.label', { title }) }}</h1>
      <div class="relative flex min-h-0 flex-1 flex-col">
        <main
          ref="scroller"
          class="flex min-h-0 flex-1 overflow-y-auto px-8 py-10 md:px-16"
          :class="fade"
          :tabindex="scrollable ? 0 : undefined"
          :aria-label="t('presentation.slide', position)"
          aria-live="polite"
        >
          <div ref="slideContent" class="my-auto w-full">
            <PresentationSlide :key="index" :source="slide" @open-note="openNote" />
          </div>
        </main>
        <BaseButton
          v-if="edges.end"
          variant="secondary"
          class="absolute bottom-2 left-1/2 -translate-x-1/2"
          data-testid="presentation-more"
          @click="pageDown"
        >
          <ArrowDown class="size-4" aria-hidden="true" />
          {{ t('presentation.more') }}
        </BaseButton>
      </div>
      <footer class="flex items-center justify-between gap-3 px-4 py-2 text-sm text-ink-soft">
        <span class="truncate">{{ title }}</span>
        <div class="flex items-center gap-1">
          <BaseIconButton
            class="size-11!"
            :label="t('presentation.previous')"
            :disabled="index === 0"
            @click="previous"
          >
            <ChevronLeft class="size-5" aria-hidden="true" />
          </BaseIconButton>
          <span data-testid="presentation-counter" class="tabular-nums">{{
            t('presentation.counter', position)
          }}</span>
          <BaseIconButton
            class="size-11!"
            :label="t('presentation.next')"
            :disabled="index === total - 1"
            @click="next"
          >
            <ChevronRight class="size-5" aria-hidden="true" />
          </BaseIconButton>
          <BaseIconButton class="size-11!" :label="t('presentation.exit')" @click="exit">
            <X class="size-5" aria-hidden="true" />
          </BaseIconButton>
        </div>
      </footer>
    </template>
  </div>
</template>
