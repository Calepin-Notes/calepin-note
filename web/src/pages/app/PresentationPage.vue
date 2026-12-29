<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight, X } from 'lucide-vue-next'
import { usePresentation } from '@/composables/usePresentation'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import PresentationSlide from '@/components/presentation/PresentationSlide.vue'

/**
 * Presentation mode of a note (SPEC §8.10, desktop app): the note as
 * slides cut at its headings, one at a time over the whole window, moved
 * with the arrow keys (or the buttons), Escape to go back.
 */
const { t } = useI18n()
const { note, slides, index, slide, next, previous, exit, openNote } = usePresentation()
const title = computed(() => note.value?.title.trim() || t('notes.list.untitled'))
const total = computed(() => slides.value.length)
const position = computed(() => ({ current: index.value + 1, total: total.value }))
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
      <main
        class="flex min-h-0 flex-1 overflow-y-auto px-8 py-10 md:px-16"
        :aria-label="t('presentation.slide', position)"
        aria-live="polite"
      >
        <PresentationSlide :key="index" :source="slide" class="my-auto w-full" @open-note="openNote" />
      </main>
      <footer class="flex items-center justify-between gap-3 px-4 py-2 text-sm text-ink-soft">
        <span class="truncate">{{ title }}</span>
        <div class="flex items-center gap-1">
          <BaseIconButton :label="t('presentation.previous')" :disabled="index === 0" @click="previous">
            <ChevronLeft class="size-4" aria-hidden="true" />
          </BaseIconButton>
          <span data-testid="presentation-counter" class="tabular-nums">{{
            t('presentation.counter', position)
          }}</span>
          <BaseIconButton :label="t('presentation.next')" :disabled="index === total - 1" @click="next">
            <ChevronRight class="size-4" aria-hidden="true" />
          </BaseIconButton>
          <BaseIconButton :label="t('presentation.exit')" @click="exit">
            <X class="size-4" aria-hidden="true" />
          </BaseIconButton>
        </div>
      </footer>
    </template>
  </div>
</template>
