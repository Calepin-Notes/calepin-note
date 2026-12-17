<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PluginEntry } from '@/helpers/desktop_plugins'
import { canTogglePlugin, pluginKey } from '@/helpers/plugin_settings'
import { usePluginsStore } from '@/stores/plugins'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import SettingsSection from '../SettingsSection.vue'
import PluginRow from './PluginRow.vue'

/**
 * « Plugins » (SPEC §8.10, issue #210, desktop app only): the folders of
 * `plugins/`, each turned on only after a confirmation that approves the
 * files the user sees; a changed plugin stays off until approved again.
 * Hidden where there is no native side (web).
 */
const { t } = useI18n()
const plugins = usePluginsStore()
/** The plugin the confirmation is (or was last) about: kept once it closes, `confirm` comes after. */
const pending = ref<Extract<PluginEntry, { fingerprint: string }> | null>(null)
const confirmOpen = ref(false)
const error = ref<string | null>(null)

const pendingName = computed(() => pending.value?.manifest.name ?? '')

function toggle(entry: PluginEntry, on: boolean) {
  error.value = null
  if (!canTogglePlugin(entry)) return
  if (on) {
    pending.value = entry
    confirmOpen.value = true
  } else
    void run(
      () => plugins.revoke(entry.manifest.id),
      () => t('settings.plugins.revokeFailed')
    )
}

// A changed plugin's old approval: its switch is off, it can only be forgotten here.
function forget(entry: PluginEntry) {
  error.value = null
  if (!canTogglePlugin(entry)) return
  void run(
    () => plugins.revoke(entry.manifest.id),
    () => t('settings.plugins.revokeFailed')
  )
}

function approve() {
  const entry = pending.value
  if (!entry) return
  void run(
    () => plugins.approve(entry.manifest.id, entry.fingerprint),
    (failure) => t(`settings.plugins.approveFailed.${String(failure)}`)
  )
}

// An action of the section, its failure told under the list.
async function run(action: () => Promise<void>, message: (failure: unknown) => string) {
  try {
    await action()
  } catch (failure) {
    error.value = message(failure)
  }
}

// A reload, not a navigation: plugins only run when the app starts.
function reload() {
  window.location.reload()
}
</script>

<template>
  <SettingsSection
    v-if="plugins.available"
    :title="t('settings.plugins.title')"
    :description="t('settings.plugins.description')"
  >
    <div class="flex flex-col gap-3" data-testid="plugins-section">
      <BaseAlert v-if="plugins.listFailed" tone="error">{{ t('settings.plugins.listFailed') }}</BaseAlert>
      <p v-else-if="plugins.entries.length === 0" class="text-sm text-cocoa-soft">
        {{ t('settings.plugins.empty') }}
      </p>
      <ul v-else class="flex flex-col gap-3">
        <PluginRow
          v-for="entry in plugins.entries"
          :key="pluginKey(entry)"
          :entry="entry"
          :run="plugins.runs[pluginKey(entry)]"
          @toggle="toggle(entry, $event)"
          @forget="forget(entry)"
        />
      </ul>
      <BaseAlert v-if="error" tone="error">{{ error }}</BaseAlert>
      <div v-if="plugins.reloadNeeded" class="flex flex-wrap items-center gap-2">
        <p class="text-sm text-cocoa" role="status">{{ t('settings.plugins.reloadNeeded') }}</p>
        <BaseButton variant="secondary" @click="reload">{{ t('settings.plugins.reload') }}</BaseButton>
      </div>
      <div class="flex flex-wrap gap-2">
        <BaseButton
          variant="secondary"
          @click="run(plugins.openDir, () => t('settings.plugins.openFailed'))"
          >{{ t('settings.plugins.openFolder') }}</BaseButton
        >
        <BaseButton variant="secondary" @click="plugins.refresh()">{{
          t('settings.plugins.refresh')
        }}</BaseButton>
      </div>
    </div>
    <ConfirmDialog
      v-model:open="confirmOpen"
      :title="t('settings.plugins.confirm.title', { name: pendingName })"
      :body="t('settings.plugins.confirm.body', { name: pendingName })"
      :confirm-label="t('settings.plugins.confirm.confirm')"
      :cancel-label="t('notes.confirm.cancel')"
      @confirm="approve"
    />
  </SettingsSection>
</template>
