<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseAnchoredPopover from '@/components/base/BaseAnchoredPopover.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseProgress from '@/components/base/BaseProgress.vue'

/** Catalogue entries of the guidance components: progress bar and anchored popover. */
const { t } = useI18n()
const step = ref(2)
const popoverOpen = ref(false)
const anchored = ref(true)
const anchor = ref<HTMLElement | null>(null)

function show(withAnchor: boolean): void {
  anchored.value = withAnchor
  popoverOpen.value = true
}
</script>

<template>
  <section class="flex max-w-md flex-col gap-4" data-testid="design-guidance">
    <h2 class="text-2xl font-extrabold">{{ t('design.guidance') }}</h2>
    <BaseProgress :value="step" :max="5" :label="t('design.progressLabel', { current: step, total: 5 })" />
    <div class="flex flex-wrap gap-3">
      <BaseButton variant="secondary" :disabled="step <= 1" @click="step -= 1">
        {{ t('design.previous') }}
      </BaseButton>
      <BaseButton variant="secondary" :disabled="step >= 5" @click="step += 1">{{
        t('design.next')
      }}</BaseButton>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <span ref="anchor" class="rounded-control bg-surface-muted px-2 py-1 text-ui">{{
        t('design.popoverAnchor')
      }}</span>
      <BaseButton variant="secondary" @click="show(true)">{{ t('design.popoverAnchored') }}</BaseButton>
      <BaseButton variant="secondary" @click="show(false)">{{ t('design.popoverCentered') }}</BaseButton>
    </div>
    <BaseAnchoredPopover
      v-model:open="popoverOpen"
      :anchor="anchored ? anchor : null"
      :title="t('design.popoverTitle')"
      :counter="t('design.popoverCounter')"
    >
      {{ t('design.popoverBody') }}
      <template #actions>
        <BaseButton autofocus @click="popoverOpen = false">{{ t('design.popoverClose') }}</BaseButton>
      </template>
    </BaseAnchoredPopover>
  </section>
</template>
