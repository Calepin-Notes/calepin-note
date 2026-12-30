<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CircleCheck, LoaderCircle } from 'lucide-vue-next'
import { brand } from '@calepin/shared/brand'
import { useAppLocale } from '@/composables/useAppLocale'
import { useOnline } from '@/composables/useOnline'
import { useAgentsStore } from '@/stores/agents'
import { useOnboardingStore } from '@/stores/onboarding'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import McpAccessToggle from '@/components/settings/agents/McpAccessToggle.vue'
import McpConnectSnippets from '@/components/settings/agents/McpConnectSnippets.vue'
import GuideLink from './GuideLink.vue'

/**
 * "Connect your AI agent" (SPEC §8.7, §8.9): creates one MCP token and
 * shows what connects Claude Code, Codex or another agent, token included, then tells
 * when the agent has made its first call. The token lives in the store:
 * coming back to this step shows the same one. Offline, the step says it
 * needs a connection and lets the user go on. Once the token is there, it
 * points to the rule that gives each project its notebook. With the access
 * of the agents switched off, only the switch is left: no command would work.
 */
const { t } = useI18n()
const agents = useAgentsStore()
const onboarding = useOnboardingStore()
const online = useOnline()
const locale = useAppLocale()

const canSetUp = computed(() => onboarding.agentStatus === 'idle' || onboarding.agentStatus === 'creating')
</script>

<template>
  <div class="flex flex-col gap-3" data-testid="onboarding-step-agent">
    <p class="text-sm">
      {{ t('onboarding.agent.intro', { name: brand.name }) }}
      <GuideLink>{{ t('onboarding.agent.learnMore') }}</GuideLink>
    </p>
    <McpAccessToggle />
    <template v-if="agents.accessEnabled">
      <div
        v-if="onboarding.agentStatus === 'ready' && onboarding.agentToken"
        class="flex flex-col gap-2"
        data-testid="agent-ready"
      >
        <p class="text-sm text-ink-soft">{{ t('onboarding.agent.shownOnce') }}</p>
        <McpConnectSnippets :secret="onboarding.agentToken.secret" />
        <p role="status" class="flex items-center gap-2 text-sm font-semibold" data-testid="agent-connection">
          <template v-if="onboarding.agentConnected">
            <CircleCheck class="size-4 shrink-0 text-ink" aria-hidden="true" />
            {{ t('onboarding.agent.connected') }}
          </template>
          <template v-else>
            <LoaderCircle class="size-4 shrink-0 text-ink-soft motion-safe:animate-spin" aria-hidden="true" />
            {{ t('onboarding.agent.waiting') }}
          </template>
        </p>
        <p class="text-sm text-ink-soft" data-testid="agent-rules-hint">
          {{ t('onboarding.agent.rules') }}
          <GuideLink guide="context">{{ t('onboarding.agent.rulesGuide') }}</GuideLink>
        </p>
      </div>
      <BaseAlert v-else-if="onboarding.agentStatus === 'exists'" data-testid="agent-exists">
        {{ t('onboarding.agent.exists', { name: onboarding.existingTokenName }) }}
      </BaseAlert>
      <BaseAlert v-else-if="!online" data-testid="agent-offline">{{
        t('onboarding.agent.offline')
      }}</BaseAlert>
      <template v-else>
        <BaseAlert v-if="onboarding.agentStatus === 'failed'" tone="error">
          {{ t('onboarding.agent.failed') }}
        </BaseAlert>
        <div class="flex flex-col items-start gap-1">
          <BaseButton
            variant="secondary"
            :loading="onboarding.agentStatus === 'creating'"
            data-testid="agent-set-up"
            @click="onboarding.setUpAgent(locale)"
          >
            {{ canSetUp ? t('onboarding.agent.setUp') : t('onboarding.agent.retry') }}
          </BaseButton>
          <p class="text-sm text-ink-soft">{{ t('onboarding.agent.setUpHint') }}</p>
        </div>
      </template>
    </template>
    <p v-if="onboarding.agentStatus !== 'ready'" class="text-sm text-ink-soft">
      {{ t('onboarding.agent.later') }}
    </p>
  </div>
</template>
