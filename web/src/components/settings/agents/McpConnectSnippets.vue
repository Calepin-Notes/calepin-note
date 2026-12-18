<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { mcpConnectSnippets, mcpConnectTargets, type McpConnectTarget } from '@calepin/shared'
import { serverOrigin } from '@/api/server_url'
import BaseRadioGroup from '@/components/base/BaseRadioGroup.vue'
import CopyableValue from './CopyableValue.vue'

interface Props {
  secret: string
}

/**
 * What to copy to connect an agent with a fresh MCP token: one choice per
 * agent (Claude Code, Codex, JSON configuration for the others), token
 * included. Shown by the token dialog and the first-launch assistant.
 */
const props = defineProps<Props>()
const { t } = useI18n()

const target = ref<McpConnectTarget>('claude_code')
const options = computed(() =>
  mcpConnectTargets.map((value) => ({ value, label: t(`settings.agents.targets.${value}`) }))
)
const snippet = computed(
  () => mcpConnectSnippets({ origin: serverOrigin(), secret: props.secret })[target.value]
)
</script>

<template>
  <div class="flex flex-col gap-3">
    <BaseRadioGroup
      v-model="target"
      :legend="t('settings.agents.connectWith')"
      :options="options"
      data-testid="connect-target"
    />
    <CopyableValue :label="t(`settings.agents.snippets.${target}`)" :value="snippet" kind="command" />
    <p class="text-xs text-cocoa-soft" data-testid="connect-hint">
      {{ t(`settings.agents.snippetHints.${target}`) }}
    </p>
  </div>
</template>
