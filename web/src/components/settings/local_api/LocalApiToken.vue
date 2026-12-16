<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Eye, RefreshCw } from 'lucide-vue-next'
import { localApiExample } from '@/helpers/local_api_settings'
import { useLocalApiStore } from '@/stores/local_api'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import CopyableValue from '../agents/CopyableValue.vue'

/**
 * The local server's token (SPEC §8.10): hidden until asked for, copyable,
 * with a first request to try; a new token (after confirmation) stops the
 * old one at once.
 */
const { t } = useI18n()
const localApi = useLocalApiStore()
const confirmOpen = ref(false)
const failed = ref(false)

const example = computed(() =>
  localApi.token ? localApiExample(localApi.settings.port, localApi.token) : ''
)

async function run(action: () => Promise<void>) {
  failed.value = false
  try {
    await action()
  } catch {
    failed.value = true
  }
}
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="local-api-token">
    <BaseAlert v-if="failed" tone="error">{{ t('settings.localApi.token.loadFailed') }}</BaseAlert>
    <BaseButton
      v-if="!localApi.token"
      variant="secondary"
      class="self-start"
      @click="run(localApi.loadToken)"
    >
      <Eye class="size-4" aria-hidden="true" />
      {{ t('settings.localApi.token.show') }}
    </BaseButton>
    <template v-else>
      <CopyableValue :label="t('settings.localApi.token.label')" :value="localApi.token" kind="secret" />
      <CopyableValue :label="t('settings.localApi.example')" :value="example" kind="command" />
      <p class="text-xs text-cocoa-soft">{{ t('settings.localApi.docs') }}</p>
      <BaseButton variant="secondary" class="self-start" @click="confirmOpen = true">
        <RefreshCw class="size-4" aria-hidden="true" />
        {{ t('settings.localApi.token.renew') }}
      </BaseButton>
    </template>
    <ConfirmDialog
      v-model:open="confirmOpen"
      :title="t('settings.localApi.token.renewTitle')"
      :body="t('settings.localApi.token.renewBody')"
      :confirm-label="t('settings.localApi.token.renewConfirm')"
      :cancel-label="t('notes.confirm.cancel')"
      @confirm="run(localApi.regenerateToken)"
    />
  </div>
</template>
