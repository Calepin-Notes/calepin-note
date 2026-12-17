<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ArrowLeft } from 'lucide-vue-next'
import { mainContentId } from '@/helpers/skip_link'
import BaseButton from '@/components/base/BaseButton.vue'
import AccountSection from '@/components/settings/account/AccountSection.vue'
import AppearanceSection from '@/components/settings/AppearanceSection.vue'
import AgentsSection from '@/components/settings/agents/AgentsSection.vue'
import AssistantSection from '@/components/settings/assistant/AssistantSection.vue'
import DeleteAccountSection from '@/components/settings/DeleteAccountSection.vue'
import ImportSection from '@/components/settings/ImportSection.vue'
import LegalSection from '@/components/settings/LegalSection.vue'
import LocalApiSection from '@/components/settings/local_api/LocalApiSection.vue'
import UserFilesSection from '@/components/settings/user_files/UserFilesSection.vue'
import PluginsSection from '@/components/settings/plugins/PluginsSection.vue'
import SecuritySection from '@/components/settings/security/SecuritySection.vue'
import ShortcutsSection from '@/components/settings/ShortcutsSection.vue'
import StorageSection from '@/components/settings/StorageSection.vue'
import TemplatesSection from '@/components/templates/TemplatesSection.vue'

/**
 * Settings, one section component per topic (later phases add theirs).
 * Rendered inside the signed-in layout: the library and sync keep running.
 */
const { t } = useI18n()
</script>

<template>
  <main
    :id="mainContentId"
    tabindex="-1"
    class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-2"
    data-testid="settings-page"
  >
    <div class="flex flex-wrap items-center gap-3">
      <BaseButton variant="secondary" :to="{ name: 'home' }">
        <ArrowLeft class="size-4" aria-hidden="true" />
        {{ t('settings.backToNotes') }}
      </BaseButton>
      <h1 class="font-display text-lg font-semibold text-cocoa">{{ t('settings.title') }}</h1>
    </div>
    <div class="flex max-w-3xl flex-col gap-3">
      <AccountSection />
      <AppearanceSection />
      <StorageSection />
      <ImportSection />
      <TemplatesSection />
      <SecuritySection />
      <AgentsSection />
      <AssistantSection />
      <LocalApiSection />
      <UserFilesSection />
      <PluginsSection />
      <ShortcutsSection />
      <LegalSection />
      <DeleteAccountSection />
    </div>
  </main>
</template>
