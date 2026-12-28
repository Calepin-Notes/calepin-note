<script setup lang="ts">
import { onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft } from 'lucide-vue-next'
import { mainContentId } from '@/helpers/skip_link'
import { guideAnchors, guideIds } from '@/onboarding/guides'
import { useOnboardingStore } from '@/stores/onboarding'
import { useTourStore } from '@/stores/tour'
import { useWhatsNewStore } from '@/stores/whats_new'
import BaseButton from '@/components/base/BaseButton.vue'
import HelpGuide from '@/components/help/HelpGuide.vue'
import SettingsSection from '@/components/settings/SettingsSection.vue'

/**
 * Help (SPEC §8.9): opens the first-launch assistant or the tour again,
 * both on the notes screen, opens the news of the versions, and shows the guides ("Plan with your agent",
 * "One place for the context of your projects").
 * Rendered inside the signed-in layout: the library and sync keep running.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const onboarding = useOnboardingStore()
const tour = useTourStore()
const whatsNew = useWhatsNewStore()

/** Relaunching never changes what the account recorded. */
async function relaunchAssistant(): Promise<void> {
  await router.push({ name: 'home' })
  onboarding.relaunch()
}

async function restartTour(): Promise<void> {
  await router.push({ name: 'home' })
  tour.start()
}

/**
 * A link to a guide lands on its section. Each guide that shows its text
 * moves what is below it, so the page goes there again until the reader
 * scrolls by themselves.
 */
const asked = guideIds.find((id) => route?.hash === `#${guideAnchors[id]}`)
let following = asked !== undefined

function stopFollowing(): void {
  following = false
}

function goToAskedGuide(): void {
  if (!following || !asked) return
  document.getElementById(guideAnchors[asked])?.scrollIntoView?.({ block: 'start' })
}

onMounted(goToAskedGuide)
</script>

<template>
  <!-- `relative`: keeps the visually hidden texts (absolute) inside this scroller, not stretching the window. -->
  <main
    :id="mainContentId"
    tabindex="-1"
    class="relative flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-2"
    data-testid="help-page"
    @wheel.passive="stopFollowing"
    @touchmove.passive="stopFollowing"
    @keydown="stopFollowing"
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
      <SettingsSection :title="t('whatsNew.title')" :description="t('whatsNew.help.description')">
        <div>
          <BaseButton variant="secondary" data-testid="help-whats-new" @click="whatsNew.show()">
            {{ t('whatsNew.help.open') }}
          </BaseButton>
        </div>
      </SettingsSection>
      <HelpGuide
        v-for="id in guideIds"
        :id="guideAnchors[id]"
        :key="id"
        :guide="id"
        @shown="goToAskedGuide"
      />
    </div>
  </main>
</template>
