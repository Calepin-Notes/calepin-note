<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-vue-next'
import { formatByteSize } from '@/helpers/byte_size'
import type { PersistenceState } from '@/helpers/storage_persistence'
import { useStoragePersistence } from '@/composables/useStoragePersistence'
import BaseButton from '@/components/base/BaseButton.vue'
import ExportAllButton from '@/components/export/ExportAllButton.vue'
import ServerExportButton from '@/components/export/ServerExportButton.vue'
import SettingsSection from './SettingsSection.vue'

/**
 * « Stockage et hors ligne » (SPEC §7): whether the browser keeps the local
 * notes for good, the space they use, and the « Exporter tout » safety net.
 */
const { t, locale } = useI18n()
const { state, usage, requesting, request } = useStoragePersistence()

const icons: Record<PersistenceState, Component> = {
  granted: ShieldCheck,
  denied: ShieldAlert,
  unsupported: ShieldQuestion,
}

const usageText = computed(() =>
  usage.value
    ? t('settings.storage.usage.value', {
        used: formatByteSize(usage.value.usage, locale.value),
        quota: formatByteSize(usage.value.quota, locale.value),
      })
    : t('settings.storage.usage.unknown')
)
</script>

<template>
  <SettingsSection :title="t('settings.storage.title')" :description="t('settings.storage.description')">
    <div data-testid="storage-persistence">
      <h3 class="text-sm font-semibold text-cocoa">{{ t('settings.storage.persistence.label') }}</h3>
      <p v-if="state === null" class="mt-1 text-sm text-cocoa-soft">{{ t('common.loading') }}</p>
      <template v-else>
        <p
          class="mt-2 inline-flex items-center gap-2 rounded-control bg-butter px-2 py-0.5 text-xs font-semibold"
        >
          <component
            :is="icons[state]"
            class="size-4 shrink-0"
            :class="state === 'granted' ? 'text-cocoa-soft' : 'text-coral-deep'"
            aria-hidden="true"
          />
          <span data-testid="storage-persistence-state">{{
            t(`settings.storage.persistence.${state}`)
          }}</span>
        </p>
        <p class="mt-2 max-w-prose text-sm text-cocoa-soft">
          {{ t(`settings.storage.persistence.${state}Help`) }}
        </p>
        <BaseButton
          v-if="state === 'denied'"
          variant="secondary"
          class="mt-3"
          :loading="requesting"
          @click="request()"
        >
          {{ t('settings.storage.persistence.retry') }}
        </BaseButton>
      </template>
    </div>
    <div>
      <h3 class="text-sm font-semibold text-cocoa">{{ t('settings.storage.usage.label') }}</h3>
      <p class="mt-1 font-mono text-sm text-cocoa-soft" data-testid="storage-usage">
        {{ state === null ? t('common.loading') : usageText }}
      </p>
    </div>
    <div>
      <h3 class="text-sm font-semibold text-cocoa">{{ t('settings.storage.export.label') }}</h3>
      <p class="mt-1 max-w-prose text-sm text-cocoa-soft">{{ t('settings.storage.export.help') }}</p>
      <div class="mt-3">
        <ExportAllButton />
      </div>
      <div class="mt-4">
        <ServerExportButton />
      </div>
    </div>
  </SettingsSection>
</template>
