<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bot, Eye, PenLine, Trash2 } from 'lucide-vue-next'
import type { AgentAction } from '@calepin/shared'
import { useDateFormat } from '@/composables/useDateFormat'
import type { ActivityEntry } from '@/helpers/agent_activity'
import { useAgentsStore } from '@/stores/agents'
import { useNavigationStore } from '@/stores/navigation'
import SidebarSection from './SidebarSection.vue'

/** Lines of activity shown in the sidebar. */
const shownLines = 5

const { t } = useI18n()
const { format } = useDateFormat()
const agents = useAgentsStore()
const navigation = useNavigationStore()

const icons: Record<AgentAction, typeof Eye> = { read: Eye, write: PenLine, trash: Trash2 }
const lines = computed(() => agents.recentActivity.slice(0, shownLines))

function describe(entry: ActivityEntry): string {
  const title = entry.noteTitle?.trim() || t('notes.sidebar.agents.unknownNote')
  return t(`notes.sidebar.agents.actions.${entry.action}`, { agent: entry.tokenName, title })
}
</script>

<template>
  <SidebarSection :title="t('notes.sidebar.agents.title')" collapse-id="agents" data-testid="sidebar-agents">
    <p class="pl-1.5 text-xs text-cocoa-soft" data-testid="agent-count">
      {{ t('notes.sidebar.agents.count', agents.connected.length) }}
    </p>
    <ul v-if="agents.connected.length > 0" class="flex flex-wrap gap-1 pl-1.5" data-testid="connected-agents">
      <li
        v-for="agent in agents.connected"
        :key="agent.name"
        class="flex items-center gap-1 rounded-pill bg-white px-1.5 text-xs"
      >
        <Bot class="size-3.5 text-coral-deep" aria-hidden="true" />
        <span class="max-w-32 truncate">{{ agent.name }}</span>
        <span class="sr-only">{{ t('notes.sidebar.agents.connected') }}</span>
      </li>
    </ul>
    <p v-if="lines.length === 0" class="pl-1.5 text-xs text-cocoa-soft" data-testid="agent-no-activity">
      {{ t('notes.sidebar.agents.noActivity') }}
    </p>
    <ul v-else class="flex flex-col" data-testid="agent-activity">
      <li v-for="entry in lines" :key="entry.id">
        <button
          type="button"
          class="flex min-h-7 pointer-coarse:min-h-11 w-full min-w-0 items-center gap-1.5 rounded-control pl-1.5 text-left text-xs transition-colors hover:bg-selected/50 disabled:cursor-default"
          :disabled="entry.noteTitle === null"
          @click="entry.noteId && navigation.open(entry.noteId)"
        >
          <component :is="icons[entry.action]" class="size-3.5 shrink-0 text-cocoa-soft" aria-hidden="true" />
          <span class="min-w-0 flex-1 truncate">{{ describe(entry) }}</span>
          <time class="shrink-0 pr-1 text-cocoa-soft tabular-nums" :datetime="entry.createdAt">{{
            format(entry.createdAt, 'time')
          }}</time>
        </button>
      </li>
    </ul>
  </SidebarSection>
</template>
