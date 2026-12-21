<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { agentRulesSnippet } from '@calepin/shared'
import { notebookPathLabels } from '@/helpers/notebook_tree'
import { useNotebooksStore } from '@/stores/notebooks'
import BaseSelect from '@/components/base/BaseSelect.vue'
import GuideLink from '@/components/onboarding/GuideLink.vue'
import SettingsSection from '../SettingsSection.vue'
import CopyableValue from './CopyableValue.vue'

/**
 * « Contexte de projet pour vos agents » (SPEC §8.7, §10): the rule to
 * paste into a repository's agent instructions file, for the notebook the
 * user picks, so that every agent files and finds the plans, decisions and
 * research of the project in that notebook. Built on the device, from the
 * local notebooks: works offline, holds no token.
 */
const { t } = useI18n()
const notebooks = useNotebooksStore()
const notebookId = ref('')

const options = computed(() => {
  const labels = notebookPathLabels(notebooks.all)
  return notebooks.all
    .map((notebook) => ({ value: notebook.id, label: labels.get(notebook.id) ?? notebook.name }))
    .toSorted((a, b) => a.label.localeCompare(b.label))
})
const chosen = computed(() => notebooks.all.find((notebook) => notebook.id === notebookId.value))
const snippet = computed(() => (chosen.value ? agentRulesSnippet({ notebook: chosen.value.name }) : ''))

/** The first notebook until the user picks one; again when the chosen one goes away. */
watchEffect(() => {
  if (!chosen.value) notebookId.value = options.value[0]?.value ?? ''
})
</script>

<template>
  <SettingsSection
    :title="t('settings.agents.rules.title')"
    :description="t('settings.agents.rules.description')"
  >
    <div class="flex flex-col gap-3" data-testid="agent-rules-section">
      <BaseSelect v-model="notebookId" :label="t('settings.agents.rules.notebook')" :options="options" />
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
