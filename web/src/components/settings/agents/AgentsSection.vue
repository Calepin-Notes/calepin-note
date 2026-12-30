<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'
import { useAccessTokens } from '@/composables/useAccessTokens'
import { useFormSubmit } from '@/composables/useFormSubmit'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import BaseSection from '@/components/base/BaseSection.vue'
import McpAccessToggle from './McpAccessToggle.vue'
import TokenCreateDialog from './TokenCreateDialog.vue'
import TokenRow from './TokenRow.vue'

/**
 * « Agents IA » (SPEC §8.7, §10): MCP tokens, each shown once at creation
 * with the command that connects Claude Code, listed with their last use,
 * revocable, and the switch that cuts the access of them all. Online only: tokens live on the server.
 */
const { t } = useI18n()
const { tokens, state, load, create, revoke } = useAccessTokens()
const { errorKey, submit } = useFormSubmit()
const creating = ref(false)
const revokingId = ref<number | null>(null)
/** The confirmation closes itself before it emits: the target is kept apart. */
const confirmOpen = ref(false)
const revokingName = computed(() => tokens.value.find((token) => token.id === revokingId.value)?.name ?? '')

function askRevoke(id: number) {
  revokingId.value = id
  confirmOpen.value = true
}

async function confirmRevoke() {
  const id = revokingId.value
  if (id !== null) await submit(() => revoke(id))
}

onMounted(load)
</script>

<template>
  <BaseSection :title="t('settings.agents.title')" :description="t('settings.agents.description')">
    <div class="flex flex-col gap-3" data-testid="agents-section">
      <McpAccessToggle />
      <BaseAlert v-if="errorKey" tone="error">{{ t(errorKey) }}</BaseAlert>
      <p v-if="state === 'loading'" class="text-sm text-ink-soft">{{ t('common.loading') }}</p>
      <BaseAlert v-else-if="state === 'error'" tone="error">
        {{ t('settings.agents.loadFailed') }}
        <BaseButton variant="secondary" class="mt-2" @click="load">{{
          t('settings.agents.retry')
        }}</BaseButton>
      </BaseAlert>
      <template v-else>
        <p v-if="tokens.length === 0" class="text-sm text-ink-soft">{{ t('settings.agents.empty') }}</p>
        <ul v-else class="flex flex-col gap-2">
          <TokenRow v-for="token in tokens" :key="token.id" :token="token" @revoke="askRevoke(token.id)" />
        </ul>
        <BaseButton class="self-start" @click="creating = true">
          <Plus class="size-4" aria-hidden="true" />
          {{ t('settings.agents.new') }}
        </BaseButton>
      </template>
    </div>
    <TokenCreateDialog v-model:open="creating" :create="create" />
    <ConfirmDialog
      v-model:open="confirmOpen"
      danger
      :title="t('settings.agents.revokeTitle', { name: revokingName })"
      :body="t('settings.agents.revokeBody')"
      :confirm-label="t('settings.agents.revoke')"
      :cancel-label="t('notes.confirm.cancel')"
      @confirm="confirmRevoke"
    />
  </BaseSection>
</template>
