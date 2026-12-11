<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'
import { useAgentGuide } from '@/composables/useAgentGuide'
import { mainContentId } from '@/helpers/skip_link'
import { guideAnchor } from '@/onboarding/guides'
import { useOnboardingStore } from '@/stores/onboarding'
import { useTourStore } from '@/stores/tour'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import SettingsSection from '@/components/settings/SettingsSection.vue'

/**
 * Help (SPEC §8.9): opens the first-launch assistant or the tour again,
 * both on the notes screen, and shows the guide "Plan with your agent".
 * Rendered inside the signed-in layout: the library and sync keep running.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const onboarding = useOnboardingStore()
const tour = useTourStore()
const guide = useAgentGuide()
const guideSection = ref<HTMLElement | null>(null)

/** Relaunching never changes what the account recorded. */
async function relaunchAssistant(): Promise<void> {
  await router.push({ name: 'home' })
  onboarding.relaunch()
}

async function restartTour(): Promise<void> {
  await router.push({ name: 'home' })
  tour.start()
}

onMounted(() => {
  if (route?.hash === `#${guideAnchor}`) guideSection.value?.scrollIntoView?.({ block: 'start' })
})
</script>

<template>
  <main
    :id="mainContentId"
    tabindex="-1"
    class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-2"
    data-testid="help-page"
  >
    <div class="flex flex-wrap items-center gap-3">
      <BaseButton variant="secondary" :to="{ name: 'home' }">
        <ArrowLeft class="size-4" aria-hidden="true" />
        {{ t('help.backToNotes') }}
      </BaseButton>
      <h1 class="font-display text-lg font-semibold text-cocoa">{{ t('help.title') }}</h1>
    </div>
    <div class="flex max-w-3xl flex-col gap-3">
      <SettingsSection :title="t('help.start.title')" :description="t('help.start.description')">
        <div class="flex flex-wrap gap-2">
          <BaseButton data-testid="help-relaunch" @click="relaunchAssistant">
            {{ t('help.start.relaunch') }}
          </BaseButton>
          <BaseButton variant="secondary" data-testid="help-restart-tour" @click="restartTour">
            {{ t('help.start.restartTour') }}
          </BaseButton>
        </div>
      </SettingsSection>
      <div :id="guideAnchor" ref="guideSection">
        <SettingsSection
          :title="guide.title.value || t('help.guide.title')"
          :description="t('help.guide.description')"
        >
          <p v-if="guide.state.value === 'loading'" class="text-sm text-cocoa-soft">
            {{ t('common.loading') }}
          </p>
          <BaseAlert v-else-if="guide.state.value === 'failed'" tone="error">
            {{ t('help.guide.failed') }}
            <BaseButton variant="secondary" class="mt-2" @click="guide.load()">
              {{ t('help.guide.retry') }}
            </BaseButton>
          </BaseAlert>
          <!-- eslint-disable vue/no-v-html -- rendered by markdown-it and sanitized by DOMPurify -->
          <div v-else class="markdown-preview" data-testid="help-guide" v-html="guide.html.value" />
          <!-- eslint-enable vue/no-v-html -->
        </SettingsSection>
      </div>
    </div>
  </main>
</template>
