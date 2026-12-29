<script setup lang="ts">
import { ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pin, Settings2, TriangleAlert } from 'lucide-vue-next'
import { noteStatuses } from '@calepin/shared'
import type { DesignSampleName } from './design_samples'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseBadge from '@/components/base/BaseBadge.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseCheckbox from '@/components/base/BaseCheckbox.vue'
import BaseChoiceCard from '@/components/base/BaseChoiceCard.vue'
import BaseChoiceTile from '@/components/base/BaseChoiceTile.vue'
import BaseEmptyState from '@/components/base/BaseEmptyState.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import BaseKbd from '@/components/base/BaseKbd.vue'
import BaseNotice from '@/components/base/BaseNotice.vue'
import BaseNoticeButton from '@/components/base/BaseNoticeButton.vue'
import BaseProgress from '@/components/base/BaseProgress.vue'
import BaseRadioGroup from '@/components/base/BaseRadioGroup.vue'
import BaseSearchField from '@/components/base/BaseSearchField.vue'
import BaseSection from '@/components/base/BaseSection.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseTextArea from '@/components/base/BaseTextArea.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import BaseToggle from '@/components/base/BaseToggle.vue'
import NoteStatusBadge from '@/components/notes/NoteStatusBadge.vue'

/** One family of base components in its states, small enough to be laid out in every theme. */
const props = defineProps<{ name: DesignSampleName }>()
const { t } = useI18n()
const text = ref('')
const choice = ref('a')
const checked = ref(true)
const group = useId()
const options = [
  { value: 'a', label: t('design.optionA') },
  { value: 'b', label: t('design.optionB') },
]
</script>

<template>
  <div v-if="props.name === 'buttons'" class="flex flex-wrap items-center gap-2">
    <BaseButton>{{ t('design.primary') }}</BaseButton>
    <BaseButton variant="secondary">{{ t('design.secondary') }}</BaseButton>
    <BaseButton variant="danger">{{ t('design.danger') }}</BaseButton>
    <BaseButton variant="quiet">{{ t('design.quiet') }}</BaseButton>
    <BaseButton loading>{{ t('design.primary') }}</BaseButton>
    <BaseButton disabled>{{ t('design.disabled') }}</BaseButton>
    <BaseIconButton :label="t('design.pin')"><Pin class="size-4" aria-hidden="true" /></BaseIconButton>
    <BaseIconButton :label="t('design.pin')" pressed>
      <Pin class="size-4" aria-hidden="true" />
    </BaseIconButton>
    <BaseKbd binding="mod+k" />
  </div>
  <div v-else-if="props.name === 'fields'" class="flex flex-col gap-3">
    <BaseTextField v-model="text" :label="t('design.sampleLabel')" :hint="t('design.sampleHint')" />
    <BaseTextField v-model="text" :label="t('design.sampleLabel')" :error="t('design.sampleError')" />
    <BaseTextArea v-model="text" :label="t('design.textArea')" :rows="2" />
    <BaseSearchField v-model="text" :label="t('design.searchField')" :placeholder="t('design.searchField')" />
    <BaseSelect v-model="choice" :label="t('design.sampleSelect')" :options="options" />
  </div>
  <div v-else-if="props.name === 'choices'" class="flex flex-col gap-3">
    <BaseRadioGroup v-model="choice" :legend="t('design.sampleSelect')" :options="options" />
    <BaseToggle v-model="checked" :label="t('design.toggle')" />
    <BaseCheckbox v-model="checked" :label="t('design.checkbox')" />
    <BaseChoiceCard
      v-model="checked"
      :title="t('design.choiceTitle')"
      :description="t('design.choiceDescription')"
    />
    <fieldset class="flex min-w-0 gap-1">
      <legend class="sr-only">{{ t('design.sampleSelect') }}</legend>
      <BaseChoiceTile
        v-for="option in options"
        :key="option.value"
        v-model="choice"
        size="icon"
        :name="group"
        :value="option.value"
        :label="option.label"
      >
        <component :is="option.value === 'a' ? Pin : Settings2" class="size-5" aria-hidden="true" />
      </BaseChoiceTile>
    </fieldset>
  </div>
  <div v-else-if="props.name === 'badges'" class="flex flex-wrap gap-2">
    <BaseBadge>{{ t('design.badgeNeutral') }}</BaseBadge>
    <BaseBadge tone="surface">{{ t('design.badgeSurface') }}</BaseBadge>
    <BaseBadge tone="success">{{ t('design.badgeSuccess') }}</BaseBadge>
    <BaseBadge tone="warning" :icon="TriangleAlert">{{ t('design.badgeWarning') }}</BaseBadge>
    <NoteStatusBadge v-for="status in noteStatuses" :key="status" :status="status" />
  </div>
  <div v-else-if="props.name === 'messages'" class="flex flex-col gap-3">
    <BaseAlert>{{ t('design.info') }}</BaseAlert>
    <BaseAlert tone="error">{{ t('design.error') }}</BaseAlert>
    <BaseNotice :text="t('design.noticeText')">
      <template #action>
        <BaseNoticeButton>{{ t('design.noticeAction') }}</BaseNoticeButton>
      </template>
    </BaseNotice>
    <BaseNotice :text="t('design.error')" tone="error" />
    <BaseProgress :value="2" :max="5" :label="t('design.progressLabel', { current: 2, total: 5 })" />
  </div>
  <div v-else class="flex flex-col gap-3">
    <BaseCard>{{ t('design.cardBody') }}</BaseCard>
    <BaseCard selected>{{ t('design.cardBody') }}</BaseCard>
    <BaseSection :title="t('design.cards')" :description="t('design.sectionHint')">
      <p>{{ t('design.cardBody') }}</p>
    </BaseSection>
    <BaseEmptyState :text="t('design.emptyText')" :hint="t('design.emptyHint')" />
  </div>
</template>
