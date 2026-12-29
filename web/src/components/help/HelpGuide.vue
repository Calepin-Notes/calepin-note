<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAgentGuide } from '@/composables/useAgentGuide'
import type { GuideId } from '@/onboarding/guides'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import SettingsSection from '@/components/settings/SettingsSection.vue'

interface Props {
  guide: GuideId
}

/**
 * One guide of the Help page: its title, then its text, loaded on demand
 * in the interface language, with a retry when the load fails. `shown`
 * tells the page once the text is on screen: the page below it has moved.
 */
const props = defineProps<Props>()
const emit = defineEmits<{ shown: [] }>()
const { t } = useI18n()
const guide = useAgentGuide(props.guide)
const text = useTemplateRef('text')

watch(
  () => guide.state.value,
  async (state) => {
    if (state !== 'ready') return
    await nextTick()
    // A block of code scrolls sideways when its lines are longer than the card: the keyboard must reach it.
    for (const block of text.value?.querySelectorAll('pre') ?? []) block.tabIndex = 0
    emit('shown')
  },
  { immediate: true }
)
</script>

<template>
  <div class="min-w-0">
    <SettingsSection
      :title="guide.title.value || t('help.guide.title')"
      :description="t(`help.guide.descriptions.${props.guide}`)"
    >
      <p v-if="guide.state.value === 'loading'" class="text-sm text-ink-soft">
        {{ t('common.loading') }}
      </p>
      <BaseAlert v-else-if="guide.state.value === 'failed'" tone="error">
        {{ t('help.guide.failed') }}
        <BaseButton variant="secondary" class="mt-2" @click="guide.load()">
          {{ t('help.guide.retry') }}
        </BaseButton>
      </BaseAlert>
      <!-- `w-full`: the auto side margins of the preview would size it by its longest line in this flex column. -->
      <!-- eslint-disable vue/no-v-html -- rendered by markdown-it and sanitized by DOMPurify -->
      <div
        v-else
        ref="text"
        class="markdown-preview w-full"
        data-testid="help-guide"
        v-html="guide.html.value"
      />
      <!-- eslint-enable vue/no-v-html -->
    </SettingsSection>
  </div>
</template>
