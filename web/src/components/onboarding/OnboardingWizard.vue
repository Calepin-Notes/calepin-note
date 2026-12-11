<script setup lang="ts">
import { computed, nextTick, ref, watch, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { brand } from '@calepin/shared/brand'
import { useAppLocale } from '@/composables/useAppLocale'
import { focusIsLost } from '@/helpers/focus'
import { wizardProgress, type WizardStep } from '@/helpers/onboarding_wizard'
import { useOnboardingStore } from '@/stores/onboarding'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import BaseProgress from '@/components/base/BaseProgress.vue'
import StepAgent from './StepAgent.vue'
import StepPlan from './StepPlan.vue'
import StepStructures from './StepStructures.vue'
import StepTour from './StepTour.vue'
import StepWelcome from './StepWelcome.vue'

/**
 * First-launch assistant (SPEC §8.9): a modal wizard of five steps with a
 * progress bar, "Back" / "Next" and "Skip setup". It opens by itself once
 * per account (see the onboarding store) and again from the help. Escape
 * closes it without an answer: it then comes back at the next load.
 */
const { t } = useI18n()
const locale = useAppLocale()
const onboarding = useOnboardingStore()

const steps: Record<WizardStep, Component> = {
  welcome: StepWelcome,
  structures: StepStructures,
  agent: StepAgent,
  plan: StepPlan,
  tour: StepTour,
}

const title = computed(() => t(`onboarding.${onboarding.step}.title`, { name: brand.name }))
const progress = computed(() => wizardProgress(onboarding.stepIndex))
const progressLabel = computed(() =>
  t('onboarding.progress', { current: progress.value.value, total: progress.value.max })
)

/**
 * A button that had the focus may leave the page with its step ("Back" on
 * the first one, "Next" on the last one): the main button takes the focus,
 * so the keyboard keeps driving the wizard.
 */
const primaryButton = ref<InstanceType<typeof BaseButton> | null>(null)
watch(
  () => onboarding.stepIndex,
  async () => {
    await nextTick()
    if (onboarding.open && focusIsLost(document)) {
      ;(primaryButton.value?.$el as HTMLElement | undefined)?.focus()
    }
  },
  { flush: 'post' }
)

/** The dialog closed by itself (Escape). */
function onOpenChange(isOpen: boolean): void {
  if (!isOpen && onboarding.open) onboarding.dismiss()
}

function finish(withTour: boolean): Promise<boolean> {
  return onboarding.finish({
    locale: locale.value,
    tour: withTour,
    defaultNotebookName: t('notes.notebook.defaultName'),
  })
}
</script>

<template>
  <BaseDialog
    :open="onboarding.open"
    :title="title"
    size="medium"
    data-testid="onboarding-wizard"
    @update:open="onOpenChange"
  >
    <BaseProgress :value="progress.value" :max="progress.max" :label="progressLabel" />
    <component :is="steps[onboarding.step]" />
    <BaseAlert v-if="onboarding.applyFailed" tone="error">{{ t('onboarding.applyFailed') }}</BaseAlert>
    <template #actions>
      <BaseButton
        variant="secondary"
        class="mr-auto"
        data-testid="onboarding-skip"
        :disabled="onboarding.applying"
        @click="onboarding.skip()"
      >
        {{ t('onboarding.skip') }}
      </BaseButton>
      <BaseButton v-if="onboarding.stepIndex > 0" variant="secondary" @click="onboarding.back()">
        {{ t('onboarding.back') }}
      </BaseButton>
      <template v-if="onboarding.isLastStep">
        <BaseButton variant="secondary" :disabled="onboarding.applying" @click="finish(false)">
          {{ t('onboarding.tour.finish') }}
        </BaseButton>
        <BaseButton ref="primaryButton" :loading="onboarding.applying" @click="finish(true)">
          {{ t('onboarding.tour.start') }}
        </BaseButton>
      </template>
      <BaseButton v-else ref="primaryButton" @click="onboarding.next()">{{
        t('onboarding.next')
      }}</BaseButton>
    </template>
  </BaseDialog>
</template>
