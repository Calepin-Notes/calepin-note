<script setup lang="ts">
import { nextTick } from 'vue'
import { useI18n } from 'vue-i18n'
import { Sparkles, X } from 'lucide-vue-next'
import { brand } from '@calepin/shared/brand'
import { focusMainContent } from '@/helpers/skip_link'
import { useWhatsNewStore } from '@/stores/whats_new'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * After an update (SPEC §8.9): a small card in a corner of the notes
 * screen, over the "New note" button on a phone. It never takes the focus;
 * the live region is always there, so screen readers announce it.
 */
const { t } = useI18n()
const whatsNew = useWhatsNewStore()

/** The button used leaves the page with the card: the focus goes to the notes, not nowhere. */
async function dismiss(): Promise<void> {
  whatsNew.markSeen()
  await nextTick()
  focusMainContent()
}
</script>

<template>
  <div
    role="status"
    class="pointer-events-none absolute inset-x-4 bottom-20 z-20 flex justify-end md:fixed md:right-4 md:bottom-4 md:left-auto"
    data-testid="whats-new-notice"
  >
    <div
      v-if="whatsNew.announced"
      class="pointer-events-auto flex max-w-sm items-start gap-2 rounded-card border border-outline bg-cream py-2 pr-1 pl-3 text-ui text-cocoa shadow-float"
    >
      <Sparkles class="mt-1 size-4 shrink-0 text-coral-deep" aria-hidden="true" />
      <div class="flex min-w-0 flex-col items-start gap-2 py-0.5">
        <p class="font-semibold">
          {{ t('whatsNew.notice.updated', { name: brand.name, version: whatsNew.announced.version }) }}
        </p>
        <BaseButton variant="secondary" @click="whatsNew.show()">{{ t('whatsNew.notice.show') }}</BaseButton>
      </div>
      <BaseIconButton :label="t('whatsNew.notice.dismiss')" @click="dismiss">
        <X class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </div>
  </div>
</template>
