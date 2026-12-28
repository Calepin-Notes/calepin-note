<script setup lang="ts">
import { nextTick, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { focusIsLost } from '@/helpers/focus'
import { focusMainContent } from '@/helpers/skip_link'
import { useAppLocale } from '@/composables/useAppLocale'
import { useDateFormat } from '@/composables/useDateFormat'
import { useWhatsNewStore } from '@/stores/whats_new'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'

/** The news of each release, newest first: from the notice after an update, or from the help. */
const { t } = useI18n()
const locale = useAppLocale()
const { format } = useDateFormat()
const { open, releases } = storeToRefs(useWhatsNewStore())

/** Midday, so that no time zone shows the day before or after. */
const day = (date: string) => format(`${date}T12:00:00`)

// Opened from the notice, which is gone: the focus goes to the notes instead.
watch(
  open,
  async (isOpen) => {
    if (isOpen) return
    await nextTick()
    if (focusIsLost(document)) focusMainContent()
  },
  { flush: 'post' }
)
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('whatsNew.title')" data-testid="whats-new-dialog">
    <!-- Focusable: a long history scrolls with the keyboard too. -->
    <div
      class="flex max-h-[60dvh] flex-col gap-4 overflow-y-auto"
      tabindex="0"
      role="region"
      :aria-label="t('whatsNew.title')"
    >
      <p v-if="releases.length === 0" class="text-sm text-cocoa-soft">{{ t('whatsNew.empty') }}</p>
      <section v-for="release in releases" :key="release.version" class="flex flex-col gap-1">
        <h3 class="text-sm font-semibold">
          {{ t('whatsNew.release', { version: release.version, date: day(release.date) }) }}
        </h3>
        <ul class="flex list-disc flex-col gap-1 pl-5 text-sm">
          <li v-for="item in release.items[locale]" :key="item">{{ item }}</li>
        </ul>
      </section>
    </div>
    <template #actions>
      <BaseButton @click="open = false">{{ t('whatsNew.close') }}</BaseButton>
    </template>
  </BaseDialog>
</template>
