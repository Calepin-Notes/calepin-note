<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { themeNames } from '@calepin/shared/brand'
import BaseRadioGroup from '@/components/base/BaseRadioGroup.vue'
import DesignSample from './DesignSample.vue'
import { designSampleNames, type DesignSampleName } from './design_samples'

/** The same components in every theme at once: `data-theme` works on any element, not only on the page. */
const { t } = useI18n()
const shown = ref<DesignSampleName>('buttons')
const options = computed(() =>
  designSampleNames.map((name) => ({ value: name, label: t(`design.samples.${name}`) }))
)
</script>

<template>
  <section class="flex flex-col gap-4" data-testid="design-themes">
    <h2 class="text-title-section">{{ t('design.everyTheme') }}</h2>
    <p class="max-w-prose text-sm text-ink-soft">{{ t('design.everyThemeHint') }}</p>
    <BaseRadioGroup v-model="shown" :legend="t('design.components')" :options="options" />
    <ul class="grid gap-4 sm:grid-cols-2">
      <li
        v-for="theme in themeNames"
        :key="theme"
        :data-theme="theme"
        class="flex min-w-0 flex-col gap-3 rounded-card border border-line bg-page p-4 text-ink"
      >
        <span class="font-mono text-xs">{{ theme }}</span>
        <DesignSample :name="shown" />
      </li>
    </ul>
  </section>
</template>
