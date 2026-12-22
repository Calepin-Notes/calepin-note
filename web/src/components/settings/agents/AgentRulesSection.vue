<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { agentRulesSnippet, isLocale, locales } from '@calepin/shared'
import { useAppLocale } from '@/composables/useAppLocale'
import { useStoredRef } from '@/composables/useStoredRef'
import { parseAgentRulesChoice } from '@/helpers/agent_rules'
import { notebookPathLabels } from '@/helpers/notebook_tree'
import { preferenceKey } from '@/helpers/preferences'
import { useLibraryStore } from '@/stores/library'
import { useNotebooksStore } from '@/stores/notebooks'
import BaseSelect from '@/components/base/BaseSelect.vue'
import GuideLink from '@/components/onboarding/GuideLink.vue'
import SettingsSection from '../SettingsSection.vue'
import CopyableValue from './CopyableValue.vue'

/**
 * « Contexte de projet pour vos agents » (SPEC §8.7, §10): the rule to
 * paste into a repository's agent instructions file, for the notebook and
 * in the language the user picks, so that every agent files and finds the
 * plans, decisions and research of the project in that notebook. Built on
 * the device, from the local notebooks: works offline, holds no token. The
 * choice is remembered per account on this device.
 */
const { t } = useI18n()
const library = useLibraryStore()
const notebooks = useNotebooksStore()
const appLocale = useAppLocale()
const choice = useStoredRef(() => preferenceKey(library.userId, 'agents.rules'), parseAgentRulesChoice)

const options = computed(() => {
  const labels = notebookPathLabels(notebooks.all)
  return notebooks.all
    .map((notebook) => ({ value: notebook.id, label: labels.get(notebook.id) ?? notebook.name }))
    .toSorted((a, b) => a.label.localeCompare(b.label))
})

/**
 * The notebook chosen, or the first one until the user picks one. A choice
 * that is not there (deleted, or not loaded yet) is kept in storage: only
 * the user's own pick replaces it.
 */
const chosen = computed(
  () => notebooks.byId.get(choice.value.notebookId ?? '') ?? notebooks.byId.get(options.value[0]?.value ?? '')
)
const notebookId = computed({
  get: () => chosen.value?.id ?? '',
  set: (id) => {
    choice.value = { ...choice.value, notebookId: id || null }
  },
})

/** The interface language until the user picks another one for the rule. */
const ruleLocale = computed(() => choice.value.locale ?? appLocale.value)
const ruleLocaleModel = computed<string>({
  get: () => ruleLocale.value,
  set: (value) => {
    if (isLocale(value)) choice.value = { ...choice.value, locale: value }
  },
})
const localeOptions = computed(() =>
  locales.map((code) => ({ value: code, label: t(`common.languages.${code}`) }))
)

const snippet = computed(() =>
  chosen.value
    ? agentRulesSnippet({
        notebook: chosen.value.name,
        notebookId: chosen.value.id,
        locale: ruleLocale.value,
      })
    : ''
)
</script>

<template>
  <SettingsSection
    :title="t('settings.agents.rules.title')"
    :description="t('settings.agents.rules.description')"
  >
    <div class="flex flex-col gap-3" data-testid="agent-rules-section">
      <div class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <BaseSelect v-model="notebookId" :label="t('settings.agents.rules.notebook')" :options="options" />
        <BaseSelect
          v-model="ruleLocaleModel"
          :label="t('settings.agents.rules.language')"
          :options="localeOptions"
        />
      </div>
      <CopyableValue
        v-if="snippet"
        :label="t('settings.agents.rules.snippet')"
        :value="snippet"
        kind="rule"
      />
      <p class="text-xs text-cocoa-soft">
        {{ t('settings.agents.rules.hint') }}
        <GuideLink guide="context">{{ t('settings.agents.rules.guide') }}</GuideLink>
      </p>
    </div>
  </SettingsSection>
</template>
