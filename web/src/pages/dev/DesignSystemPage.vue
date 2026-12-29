<script setup lang="ts">
import DesignGuidanceSection from './DesignGuidanceSection.vue'
import DesignThemesSection from './DesignThemesSection.vue'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, CircleAlert, CircleCheck, Pin, Settings2, TriangleAlert } from 'lucide-vue-next'
import { noteStatuses } from '@calepin/shared'
import {
  alertTokens,
  codeTokens,
  lightColors,
  overlayNames,
  pastelTokens,
  statusTokens,
} from '@calepin/shared/brand'
import BaseRadioGroup from '@/components/base/BaseRadioGroup.vue'
import AppearanceSection from '@/components/settings/AppearanceSection.vue'
import { buildTag } from '@/helpers/entities'
import { useNoticesStore } from '@/stores/notices'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseBadge from '@/components/base/BaseBadge.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseCard from '@/components/base/BaseCard.vue'
import BaseLink from '@/components/base/BaseLink.vue'
import SkipLink from '@/components/base/SkipLink.vue'
import BaseTextArea from '@/components/base/BaseTextArea.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import BrandLogo from '@/components/base/BrandLogo.vue'
import LocaleSwitcher from '@/components/base/LocaleSwitcher.vue'
import BaseCheckbox from '@/components/base/BaseCheckbox.vue'
import BaseChoiceCard from '@/components/base/BaseChoiceCard.vue'
import BaseChoiceTile from '@/components/base/BaseChoiceTile.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import BaseEmptyState from '@/components/base/BaseEmptyState.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import BaseMenu from '@/components/base/BaseMenu.vue'
import BaseNotice from '@/components/base/BaseNotice.vue'
import BaseNoticeButton from '@/components/base/BaseNoticeButton.vue'
import BasePopover from '@/components/base/BasePopover.vue'
import BaseToggle from '@/components/base/BaseToggle.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseFuzzyText from '@/components/base/BaseFuzzyText.vue'
import BaseKbd from '@/components/base/BaseKbd.vue'
import BaseSearchField from '@/components/base/BaseSearchField.vue'
import BaseSearchSelect from '@/components/base/BaseSearchSelect.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import PastelTile from '@/components/base/PastelTile.vue'
import NotSyncedBadge from '@/components/app/NotSyncedBadge.vue'
import ConflictBadge from '@/components/notes/ConflictBadge.vue'
import NoteStatusBadge from '@/components/notes/NoteStatusBadge.vue'
import TagChip from '@/components/notes/TagChip.vue'
import SharedBadge from '@/components/share/SharedBadge.vue'

/**
 * Development catalogue of the base components (route /design-system).
 */
const { t } = useI18n()
const sample = ref('')
const pinned = ref(false)
const choice = ref('a')
/** Swatches read the variables: they show the theme in use. */
const themeTokens = [...Object.keys(lightColors), ...overlayNames]
const statusSamples = { danger: CircleAlert, success: CircleCheck, warning: TriangleAlert }
const statusClasses = {
  danger: 'border-danger bg-danger-tint',
  success: 'border-success bg-success-tint',
  warning: 'border-warning bg-warning-tint',
}
const statusTextClasses = { danger: 'text-danger', success: 'text-success', warning: 'text-warning' }
/** Colors of the code blocks: the roles of the words, then the lines of a diff. */
const codeRoles = [...codeTokens, 'deleted', 'inserted'] as const
const checked = ref(true)
const searched = ref('')
const tileIcons = { a: Pin, b: Settings2 }
const dialogOpen = ref(false)
const wideDialogOpen = ref(false)
const notices = useNoticesStore()
/** Through the queue: at the bottom of the screen, like every message of the app. */
const showNotice = () => notices.show({ key: 'design', text: t('design.noticeText') })
const selectOptions = computed(() => [
  { value: 'a', label: t('design.optionA') },
  { value: 'b', label: t('design.optionB') },
])
const menuItems = computed(() => [
  { key: 'edit', label: t('design.menuEdit') },
  { key: 'busy', label: t('design.menuDisabled'), disabled: true },
  { key: 'delete', label: t('design.menuDelete'), danger: true },
])
const menuChoice = ref('compact')
const choiceLabels = computed(() => ({
  compact: t('design.menuChoiceCompact'),
  comfortable: t('design.menuChoiceComfortable'),
}))
const choiceItems = computed(() =>
  Object.entries(choiceLabels.value).map(([key, label]) => ({
    key,
    label,
    checked: key === menuChoice.value,
  }))
)
/** A named group above other items. */
const groupedItems = computed(() => [
  ...choiceItems.value.map((item) => ({ ...item, group: t('design.menuChoiceLabel') })),
  ...menuItems.value,
])
const sampleTags = pastelTokens.map((color) =>
  buildTag({ userId: 'demo', id: color, now: '2026-01-01T00:00:00.000Z' }, color, color)
)
</script>

<template>
  <SkipLink />
  <main class="mx-auto flex max-w-4xl flex-col gap-10 p-6">
    <header class="flex items-center justify-between">
      <h1 class="text-title-page">{{ t('design.title') }}</h1>
      <LocaleSwitcher />
    </header>
    <div class="flex items-center gap-6"><BrandLogo /><BrandLogo compact /></div>

    <section class="flex flex-col gap-2">
      <h2 class="text-title-section">{{ t('design.skipLink') }}</h2>
      <p class="text-sm text-ink-soft">{{ t('design.skipLinkHint') }}</p>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.colors') }}</h2>
      <ul class="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <li v-for="token in themeTokens" :key="token" class="flex items-center gap-3">
          <span
            class="size-10 rounded-tile border border-line"
            :style="{ backgroundColor: `var(--color-${token})` }"
          />
          <span class="font-mono text-xs">{{ token }}</span>
        </li>
      </ul>
      <h3 class="text-title-group">{{ t('design.statuses') }}</h3>
      <p class="max-w-prose text-sm text-ink-soft">{{ t('design.statusesHint') }}</p>
      <ul class="flex flex-wrap gap-3">
        <li
          v-for="status in statusTokens"
          :key="status"
          class="flex items-center gap-2 rounded-control border px-3 py-1.5"
          :class="statusClasses[status]"
        >
          <component
            :is="statusSamples[status]"
            class="size-4"
            :class="statusTextClasses[status]"
            aria-hidden="true"
          />
          {{ t(`design.statusRoles.${status}`) }}
        </li>
      </ul>
      <h3 class="text-title-group">{{ t('design.noteAlerts') }}</h3>
      <p class="max-w-prose text-sm text-ink-soft">{{ t('design.noteAlertsHint') }}</p>
      <div class="flex max-w-md flex-col gap-3">
        <div
          v-for="(token, kind) in alertTokens"
          :key="kind"
          class="markdown-alert"
          :class="`markdown-alert-${kind}`"
        >
          <p class="markdown-alert-title">{{ t(`editor.alerts.${kind}`) }}</p>
          <p class="font-mono text-xs">{{ token }}</p>
        </div>
      </div>
      <h3 class="text-title-group">{{ t('design.codeColors') }}</h3>
      <p class="max-w-prose text-sm text-ink-soft">{{ t('design.codeColorsHint') }}</p>
      <div class="code-block max-w-md" data-testid="design-code-colors">
        <pre><code><span v-for="role in codeRoles" :key="role" class="line"><span :class="`syntax-${role}`">{{ role }}</span></span></code></pre>
      </div>
      <AppearanceSection />
    </section>

    <section class="flex flex-col gap-2" data-testid="design-text">
      <h2 class="text-title-section">{{ t('design.text') }}</h2>
      <p class="text-title-page font-display">{{ t('design.titlePage') }}</p>
      <p class="text-title-screen font-display">{{ t('design.titleScreen') }}</p>
      <p class="text-title-section font-display">{{ t('design.titleSection') }}</p>
      <p class="text-title-group font-display">{{ t('design.titleGroup') }}</p>
      <p class="text-sm">{{ t('design.textBody') }}</p>
      <p class="text-xs text-ink-soft">{{ t('design.textSmall') }}</p>
    </section>

    <section class="flex max-w-md flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.radioGroups') }}</h2>
      <BaseRadioGroup v-model="choice" :legend="t('design.sampleSelect')" :options="selectOptions" />
      <BaseRadioGroup v-model="choice" :legend="t('design.disabled')" :options="selectOptions" disabled />
      <BaseRadioGroup v-model="choice" :legend="t('design.sampleSelect')" :options="selectOptions">
        <template #icon><PastelTile color="mint" size="dot" /></template>
      </BaseRadioGroup>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.buttons') }}</h2>
      <div class="flex flex-wrap gap-3">
        <BaseButton>{{ t('design.primary') }}</BaseButton>
        <BaseButton variant="secondary">{{ t('design.secondary') }}</BaseButton>
        <BaseButton variant="danger">{{ t('design.danger') }}</BaseButton>
        <BaseButton variant="quiet">{{ t('design.quiet') }}</BaseButton>
        <BaseButton loading>{{ t('design.primary') }}</BaseButton>
        <BaseButton variant="secondary" loading>{{ t('design.secondary') }}</BaseButton>
        <BaseButton disabled>{{ t('design.disabled') }}</BaseButton>
        <BaseButton variant="secondary" to="/design-system">{{ t('design.buttonLink') }}</BaseButton>
        <BaseLink to="/design-system">{{ t('design.secondary') }}</BaseLink>
      </div>
    </section>

    <section class="flex max-w-md flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.fields') }}</h2>
      <BaseTextField v-model="sample" :label="t('design.sampleLabel')" :hint="t('design.sampleHint')" />
      <BaseTextField v-model="sample" :label="t('design.sampleLabel')" :error="t('design.sampleError')" />
      <BaseTextField
        v-model="sample"
        :label="t('design.sampleNumeric')"
        inputmode="numeric"
        autocomplete="one-time-code"
      />
      <BaseTextArea v-model="sample" :label="t('design.textArea')" :hint="t('design.sampleHint')" />
      <BaseSearchField
        v-model="searched"
        :label="t('design.searchField')"
        :placeholder="t('design.searchField')"
        :clear-label="t('design.searchClear')"
      />
      <BaseSearchField v-model="searched" :label="t('design.searchField')" label-shown />
    </section>

    <section class="flex max-w-md flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.selects') }}</h2>
      <BaseSelect v-model="choice" :label="t('design.sampleSelect')" :options="selectOptions" />
      <BaseSelect v-model="choice" :label="t('design.disabled')" :options="selectOptions" disabled />
      <BaseSearchSelect v-model="choice" :label="t('design.searchSelect')" :options="selectOptions" />
      <BaseSearchSelect v-model="choice" :label="t('design.disabled')" :options="selectOptions" disabled />
      <p class="text-sm"><BaseFuzzyText :text="t('design.optionA')" :query="t('design.fuzzyQuery')" /></p>
      <p class="flex flex-wrap items-center gap-3 text-sm">
        {{ t('design.shortcuts') }}
        <BaseKbd binding="mod+shift+d" />
        <BaseKbd binding="g a" />
        <BaseKbd binding="mod+k mod+s" />
      </p>
      <div class="flex items-center gap-2">
        <BaseCheckbox v-model="checked" :label="t('design.checkbox')" />
        <span class="text-sm">{{ t('design.checkbox') }}</span>
      </div>
      <BaseToggle v-model="checked" :label="t('design.toggle')" />
      <BaseToggle v-model="checked" :label="t('design.disabled')" disabled />
      <BaseToggle v-model="checked" :label="t('design.toggle')" :hint="t('design.toggleHint')" />
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.iconButtons') }}</h2>
      <p class="text-sm text-ink-soft">{{ t('design.tooltipHint') }}</p>
      <div class="flex items-center gap-3">
        <BaseIconButton
          :label="t('design.pin')"
          binding="mod+shift+p"
          :pressed="pinned"
          @click="pinned = !pinned"
        >
          <Pin class="size-4" aria-hidden="true" />
        </BaseIconButton>
        <BaseMenu :label="t('design.menuLabel')" :items="menuItems" />
        <BaseMenu :label="t('design.menuLabel')" :items="menuItems">
          <template #header>{{ t('app.shell.signedInAs', { email: 'alice@example.test' }) }}</template>
        </BaseMenu>
        <BaseMenu
          :label="t('design.menuChoiceLabel')"
          :items="choiceItems"
          variant="text"
          align="left"
          @select="menuChoice = $event"
        >
          <template #trigger>{{ choiceItems.find((item) => item.checked)?.label }}</template>
        </BaseMenu>
        <BaseMenu :label="t('design.menuLabel')" :items="groupedItems" align="left" />
        <div class="flex items-center gap-px">
          <BaseButton class="rounded-r-none">{{ t('design.primary') }}</BaseButton>
          <BaseMenu :label="t('design.menuLabel')" :items="menuItems" variant="split">
            <template #trigger><ChevronDown class="size-4" aria-hidden="true" /></template>
          </BaseMenu>
        </div>
        <BasePopover :label="t('design.popoverLabel')">
          <template #icon><Settings2 class="size-4" aria-hidden="true" /></template>
          <BaseToggle v-model="checked" :label="t('design.toggle')" />
        </BasePopover>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.tiles') }}</h2>
      <div class="flex items-center gap-3">
        <PastelTile v-for="color in pastelTokens" :key="color" :color="color" />
      </div>
      <h3 class="text-title-group">{{ t('design.tags') }}</h3>
      <div class="flex flex-wrap gap-2">
        <TagChip v-for="tag in sampleTags" :key="tag.id" :tag="tag" />
      </div>
      <h3 class="text-title-group">{{ t('design.badges') }}</h3>
      <p class="max-w-prose text-sm text-ink-soft">{{ t('design.badgesHint') }}</p>
      <div class="flex flex-wrap gap-2" data-testid="design-badges">
        <BaseBadge>{{ t('design.badgeNeutral') }}</BaseBadge>
        <BaseBadge tone="surface">{{ t('design.badgeSurface') }}</BaseBadge>
        <BaseBadge tone="success" :icon="CircleCheck">{{ t('design.badgeSuccess') }}</BaseBadge>
        <BaseBadge tone="warning" :icon="TriangleAlert">{{ t('design.badgeWarning') }}</BaseBadge>
        <NoteStatusBadge v-for="status in noteStatuses" :key="status" :status="status" />
        <ConflictBadge />
        <NotSyncedBadge />
        <NotSyncedBadge icon-only />
        <SharedBadge />
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.dialogs') }}</h2>
      <div class="flex flex-wrap gap-3">
        <BaseButton variant="secondary" @click="dialogOpen = true">{{ t('design.openDialog') }}</BaseButton>
        <BaseButton variant="secondary" @click="wideDialogOpen = true">{{
          t('design.openWideDialog')
        }}</BaseButton>
      </div>
      <BaseDialog v-model:open="wideDialogOpen" :title="t('design.dialogTitle')" size="wide">
        <p>{{ t('design.dialogBody') }}</p>
        <template #actions>
          <BaseButton variant="secondary" @click="wideDialogOpen = false">{{
            t('design.cancel')
          }}</BaseButton>
        </template>
      </BaseDialog>
      <ConfirmDialog
        v-model:open="dialogOpen"
        danger
        :title="t('design.dialogTitle')"
        :body="t('design.dialogBody')"
        :confirm-label="t('design.confirm')"
        :cancel-label="t('design.cancel')"
      />
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.emptyStates') }}</h2>
      <BaseEmptyState :text="t('design.emptyText')" />
      <BaseEmptyState :text="t('design.emptyText')" :hint="t('design.emptyHint')">
        <BaseButton>{{ t('design.emptyAction') }}</BaseButton>
      </BaseEmptyState>
      <BaseEmptyState centered :text="t('design.emptyText')" :hint="t('design.emptyHint')">
        <BaseButton variant="secondary">{{ t('design.emptyAction') }}</BaseButton>
      </BaseEmptyState>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.notices') }}</h2>
      <p class="max-w-prose text-sm text-ink-soft">{{ t('design.noticesHint') }}</p>
      <BaseNotice :text="t('design.noticeText')">
        <template #action>
          <BaseNoticeButton>{{ t('design.noticeAction') }}</BaseNoticeButton>
        </template>
      </BaseNotice>
      <BaseNotice :text="t('design.error')" tone="error" :detail="t('design.noticeDetail')" />
      <div>
        <BaseButton variant="secondary" @click="showNotice">{{ t('design.showNotice') }}</BaseButton>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.cards') }}</h2>
      <div class="grid gap-6 sm:grid-cols-2">
        <BaseCard>{{ t('design.cardBody') }}</BaseCard>
        <BaseCard selected>{{ t('design.cardBody') }}</BaseCard>
      </div>
      <h3 class="text-title-group">{{ t('design.choices') }}</h3>
      <p class="max-w-prose text-sm text-ink-soft">{{ t('design.choicesHint') }}</p>
      <div class="grid gap-6 sm:grid-cols-2">
        <BaseChoiceCard
          v-model="checked"
          :title="t('design.choiceTitle')"
          :description="t('design.choiceDescription')"
          :icon="Pin"
        >
          <template #details>
            <p class="text-sm">{{ t('design.choiceDetails') }}</p>
          </template>
        </BaseChoiceCard>
        <fieldset class="grid min-w-0 grid-cols-2 gap-2">
          <legend class="sr-only">{{ t('design.sampleSelect') }}</legend>
          <BaseChoiceTile
            v-for="option in selectOptions"
            :key="option.value"
            v-model="choice"
            name="design-tile"
            :value="option.value"
          >
            <span class="p-3 text-sm font-semibold">{{ option.label }}</span>
          </BaseChoiceTile>
        </fieldset>
        <fieldset class="flex min-w-0 gap-1">
          <legend class="sr-only">{{ t('design.sampleSelect') }}</legend>
          <BaseChoiceTile
            v-for="option in selectOptions"
            :key="option.value"
            v-model="choice"
            size="icon"
            name="design-icon-tile"
            :value="option.value"
            :label="option.label"
          >
            <component
              :is="tileIcons[option.value as keyof typeof tileIcons]"
              class="size-5"
              aria-hidden="true"
            />
          </BaseChoiceTile>
        </fieldset>
      </div>
    </section>

    <section class="flex flex-col gap-4">
      <h2 class="text-title-section">{{ t('design.alerts') }}</h2>
      <BaseAlert>{{ t('design.info') }}</BaseAlert>
      <BaseAlert tone="error">{{ t('design.error') }}</BaseAlert>
      <BaseAlert dense>{{ t('design.info') }}</BaseAlert>
    </section>
    <DesignGuidanceSection />
    <DesignThemesSection />
  </main>
</template>
