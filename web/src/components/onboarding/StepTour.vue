<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/** Last step of the first-launch assistant: it leads into the short tour. */
const { t } = useI18n()
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="onboarding-step-tour">
    <p class="text-ui">{{ t('onboarding.tour.intro') }}</p>
    <p class="text-sm text-cocoa-soft">{{ t('onboarding.tour.summary') }}</p>
  </div>
</template>
