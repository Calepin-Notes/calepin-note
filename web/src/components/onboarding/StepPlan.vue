<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppLocale } from '@/composables/useAppLocale'
import { agentPlanningId, starterContent } from '@/onboarding/starter_content'
import { templateCatalog } from '@/templates_catalog/catalog'
import { useOnboardingStore } from '@/stores/onboarding'
import BaseToggle from '@/components/base/BaseToggle.vue'
import GuideLink from './GuideLink.vue'

/**
 * "Plan with your agent" (SPEC §8.9): one concrete way of working with an
 * agent, the starter note and template that go with it (created with the
 * rest of the starter content), and the guide.
 */
const { t } = useI18n()
const locale = useAppLocale()
const onboarding = useOnboardingStore()
const steps = ['ask', 'review', 'work'] as const
const templateTitle = computed(() => {
  const key = starterContent[locale.value].packs[agentPlanningId].templates[0]?.key
  return templateCatalog[locale.value].find((entry) => entry.key === key)?.title ?? ''
})
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="onboarding-step-plan">
    <p class="font-mono text-xs text-cocoa-soft">{{ t('onboarding.plan.subtitle') }}</p>
    <p class="text-ui">{{ t('onboarding.plan.intro') }}</p>
    <ol class="flex list-decimal flex-col gap-1 pl-5 text-ui">
      <li v-for="step in steps" :key="step">{{ t(`onboarding.plan.steps.${step}`) }}</li>
    </ol>
    <BaseToggle
      v-model="onboarding.includesAgentExample"
      :label="t('onboarding.plan.include', { template: templateTitle })"
    />
    <p class="text-ui">
      <GuideLink>{{ t('onboarding.plan.guide') }}</GuideLink>
    </p>
  </div>
</template>
