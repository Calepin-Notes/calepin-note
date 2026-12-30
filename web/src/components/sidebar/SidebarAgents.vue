<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bot, Eye, PenLine, Trash2 } from 'lucide-vue-next'
import type { AgentAction } from '@calepin/shared'
import { useDateFormat } from '@/composables/useDateFormat'
import type { ActivityEntry, KnownAgent } from '@/helpers/agent_activity'
import { useAgentsStore } from '@/stores/agents'
import { useNavigationStore } from '@/stores/navigation'
import { settingsRoute } from '@/helpers/settings_tabs'
import BaseLink from '@/components/base/BaseLink.vue'
import SidebarSection from './SidebarSection.vue'

/** Lines of activity, and agents, shown in the sidebar. */
const shownLines = 5

const { t } = useI18n()
const { format, relative } = useDateFormat()
const agents = useAgentsStore()
const navigation = useNavigationStore()

const icons: Record<AgentAction, typeof Eye> = { read: Eye, write: PenLine, trash: Trash2 }
const lines = computed(() => agents.recentActivity.slice(0, shownLines))
const connectedNames = computed(() => new Set(agents.connected.map((agent) => agent.name)))

/** When the agent last called; said to be connected in words, not by a color. */
function lastSeen(agent: KnownAgent): string {
  const when = relative(agent.lastSeenAt, agents.now)
  return connectedNames.value.has(agent.name) ? t('notes.sidebar.agents.connected', { when }) : when
}

function describe(entry: ActivityEntry): string {
  const title = entry.noteTitle?.trim() || t('notes.sidebar.agents.unknownNote')
  return t(`notes.sidebar.agents.actions.${entry.action}`, { agent: entry.tokenName, title })
}
</script>

<template>
  <SidebarSection :title="t('notes.sidebar.agents.title')" collapse-id="agents" data-testid="sidebar-agents">
    <p v-if="!agents.accessEnabled" class="pl-1.5 text-xs text-ink-soft" data-testid="agent-access-off">
      {{ t('notes.sidebar.agents.accessOff') }}
      <BaseLink :to="settingsRoute('ai')">{{ t('notes.sidebar.agents.openSettings') }}</BaseLink>
    </p>
    <p v-else class="pl-1.5 text-xs text-ink-soft" data-testid="agent-count">
      {{ t('notes.sidebar.agents.count', agents.connected.length) }}
    </p>
    <ul v-if="agents.known.length > 0" class="flex flex-col" data-testid="agent-list">
      <li
        v-for="agent in agents.known.slice(0, shownLines)"
        :key="agent.name"
        class="flex min-h-7 min-w-0 items-center gap-1.5 pl-1.5 text-xs"
      >
        <Bot class="size-3.5 shrink-0 text-ink-soft" aria-hidden="true" />
        <span class="min-w-0 flex-1 truncate">{{ agent.name }}</span>
        <time class="shrink-0 pr-1 text-ink-soft" :datetime="agent.lastSeenAt">{{ lastSeen(agent) }}</time>
      </li>
    </ul>
    <p v-if="lines.length === 0" class="pl-1.5 text-xs text-ink-soft" data-testid="agent-no-activity">
      {{ t('notes.sidebar.agents.noActivity') }}
    </p>
    <ul v-else class="flex flex-col" data-testid="agent-activity">
      <li v-for="entry in lines" :key="entry.id">
        <button
          type="button"
          class="flex min-h-7 pointer-coarse:min-h-11 w-full min-w-0 items-center gap-1.5 rounded-control pl-1.5 text-left text-xs transition-colors hover:bg-hover disabled:cursor-default"
          :disabled="entry.noteTitle === null"
          @click="entry.noteId && navigation.open(entry.noteId)"
        >
          <component :is="icons[entry.action]" class="size-3.5 shrink-0 text-ink-soft" aria-hidden="true" />
          <span class="min-w-0 flex-1 truncate">{{ describe(entry) }}</span>
          <time class="shrink-0 pr-1 text-ink-soft tabular-nums" :datetime="entry.createdAt">{{
            format(entry.createdAt, 'time')
          }}</time>
        </button>
      </li>
    </ul>
  </SidebarSection>
</template>
