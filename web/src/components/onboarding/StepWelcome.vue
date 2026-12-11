<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Bot, Compass, FolderTree, NotebookPen } from 'lucide-vue-next'

/** First step of the first-launch assistant: what the next steps offer. */
const { t } = useI18n()
const points = [
  { key: 'structures', icon: FolderTree },
  { key: 'agent', icon: Bot },
  { key: 'plan', icon: NotebookPen },
  { key: 'tour', icon: Compass },
] as const
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="onboarding-step-welcome">
    <p class="text-ui">{{ t('onboarding.welcome.intro') }}</p>
    <ul class="flex flex-col gap-2">
      <li v-for="point in points" :key="point.key" class="flex items-start gap-2 text-ui">
        <component :is="point.icon" class="mt-0.5 size-4 shrink-0 text-cocoa-soft" aria-hidden="true" />
        {{ t(`onboarding.welcome.points.${point.key}`) }}
      </li>
    </ul>
    <p class="text-sm text-cocoa-soft">{{ t('onboarding.welcome.later') }}</p>
  </div>
</template>
