<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AccessTokenSummary } from '@calepin/shared'
import { useDateFormat } from '@/composables/useDateFormat'
import BaseButton from '@/components/base/BaseButton.vue'

interface Props {
  token: AccessTokenSummary
}

const props = defineProps<Props>()
const emit = defineEmits<{ revoke: [] }>()
const { t } = useI18n()
const { format } = useDateFormat()

const details = computed(() =>
  t('settings.agents.details', {
    ability: t(`settings.agents.abilities.${props.token.ability}`),
    created: format(props.token.created_at),
    used: props.token.last_used_at
      ? t('settings.agents.lastUsedAt', { date: format(props.token.last_used_at, 'dateTime') })
      : t('settings.agents.neverUsed'),
  })
)
</script>

<template>
  <li class="flex flex-wrap items-center gap-3 rounded-control bg-white p-3" data-testid="token-row">
    <div class="flex min-w-0 flex-1 flex-col">
      <span class="truncate font-semibold text-cocoa">{{ props.token.name }}</span>
      <span class="text-xs text-cocoa-soft">{{ details }}</span>
    </div>
    <BaseButton
      variant="secondary"
      :aria-label="t('settings.agents.revokeNamed', { name: props.token.name })"
      @click="emit('revoke')"
    >
      {{ t('settings.agents.revoke') }}
    </BaseButton>
  </li>
</template>
