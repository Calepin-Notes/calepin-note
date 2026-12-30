<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useFormSubmit } from '@/composables/useFormSubmit'
import { useOnline } from '@/composables/useOnline'
import { useAgentsStore } from '@/stores/agents'
import { useAuthStore } from '@/stores/auth'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseToggle from '@/components/base/BaseToggle.vue'

/**
 * Switch of the agents' access to the account (SPEC §8.7), shown in the
 * settings and in the first-launch assistant. Online only: the access is
 * said to be off once the server refuses the agents, not before.
 */
const { t } = useI18n()
const auth = useAuthStore()
const agents = useAgentsStore()
const online = useOnline()
const { pending, errorKey, submit } = useFormSubmit()

/** The choice on its way to the server: the box shows it, disabled. */
const wanted = ref<boolean | null>(null)
const enabled = computed({
  get: () => wanted.value ?? agents.accessEnabled,
  set: (value) => void change(value),
})

async function change(value: boolean) {
  wanted.value = value
  await submit(() => auth.setMcpEnabled(value))
  wanted.value = null
}
</script>

<template>
  <div class="flex flex-col gap-2" data-testid="mcp-access">
    <BaseToggle
      v-model="enabled"
      :label="t('settings.agents.access')"
      :hint="online ? t('settings.agents.accessHint') : t('settings.agents.accessOffline')"
      :disabled="pending || !online"
    />
    <BaseAlert v-if="errorKey" tone="error">{{ t(errorKey) }}</BaseAlert>
    <BaseAlert v-if="!agents.accessEnabled" data-testid="mcp-access-off">
      {{ t('settings.agents.accessOff') }}
    </BaseAlert>
  </div>
</template>
