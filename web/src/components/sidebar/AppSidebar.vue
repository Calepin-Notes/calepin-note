<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ChartColumn,
  CircleQuestionMark,
  FolderTree,
  Layers,
  LayoutTemplate,
  Settings,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-vue-next'
import { sameView } from '@/helpers/note_filters'
import { DEFAULT_SETTINGS_TAB, settingsRoute } from '@/helpers/settings_tabs'
import { useScreen } from '@/composables/useScreen'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import SyncIndicator from '@/components/app/SyncIndicator.vue'
import SidebarAgents from './SidebarAgents.vue'
import SidebarPluginSection from '@/components/plugins/SidebarPluginSection.vue'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import SidebarItem from './SidebarItem.vue'
import SidebarNotebooks from './SidebarNotebooks.vue'
import SidebarStatuses from './SidebarStatuses.vue'
import SidebarTags from './SidebarTags.vue'

const { t } = useI18n()
const navigation = useNavigationStore()
const notebooks = useNotebooksStore()
const plugins = usePluginRegistryStore()
/** A phone tells the sync status in its header. */
const { isPhone } = useScreen()
const templatesRoute = settingsRoute('notes', 'templates')
const settingsHomeRoute = settingsRoute(DEFAULT_SETTINGS_TAB)
const linkClass =
  'flex min-h-7 pointer-coarse:min-h-11 items-center gap-1.5 rounded-control pl-1.5 text-sm text-ink transition-colors hover:bg-hover'

/** Shown while conflicts remain, and while viewing them (the empty state once resolved). */
const showsConflicts = computed(
  () => navigation.conflictNotes.length > 0 || navigation.view.kind === 'conflicts'
)

const workspace = computed(() =>
  navigation.workspaceScope && navigation.workspaceId ? notebooks.byId.get(navigation.workspaceId) : undefined
)
</script>

<template>
  <!-- It scrolls up to the edges of the column, whose padding it takes over: a focus ring is drawn
       outside its control, and what scrolls cuts it at its own edge (issue #353).
       `relative` keeps its `sr-only` texts inside: they would make the document taller than the window. -->
  <nav
    :aria-label="t('notes.sidebar.label')"
    class="relative -mx-2 -mt-1 -mb-2 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-2 pt-1 pb-2 max-md:-mb-1 max-md:gap-1 max-md:pb-1"
  >
    <div
      v-if="workspace"
      class="flex items-center gap-1 rounded-control bg-surface py-0.5 pl-2"
      data-testid="workspace-banner"
    >
      <FolderTree class="size-4 shrink-0 text-accent-strong" aria-hidden="true" />
      <p class="min-w-0 flex-1">
        <span class="block text-xs text-ink-soft">{{ t('notes.sidebar.workspace') }}</span>
        <span class="block truncate font-semibold">{{ workspace.name }}</span>
      </p>
      <BaseIconButton :label="t('notes.sidebar.leaveWorkspace')" @click="navigation.leaveWorkspace()">
        <X class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </div>
    <ul>
      <li>
        <SidebarItem
          :label="t('notes.sidebar.allNotes')"
          :count="navigation.workspaceNotes.length"
          :active="sameView(navigation.view, { kind: 'all' })"
          @select="navigation.show({ kind: 'all' })"
        >
          <template #icon><Layers class="size-4 text-ink-soft" aria-hidden="true" /></template>
        </SidebarItem>
      </li>
      <li>
        <RouterLink :to="templatesRoute" :class="linkClass" data-testid="sidebar-templates">
          <LayoutTemplate class="size-4 text-ink-soft" aria-hidden="true" />
          {{ t('notes.sidebar.templates') }}
        </RouterLink>
      </li>
      <li v-if="showsConflicts">
        <SidebarItem
          :label="t('notes.sidebar.conflicts')"
          :count="navigation.conflictNotes.length"
          :active="sameView(navigation.view, { kind: 'conflicts' })"
          @select="navigation.show({ kind: 'conflicts' })"
        >
          <template #icon><TriangleAlert class="size-4 text-warning" aria-hidden="true" /></template>
        </SidebarItem>
      </li>
    </ul>
    <SidebarNotebooks />
    <SidebarStatuses />
    <SidebarTags />
    <SidebarAgents />
    <SidebarPluginSection v-for="section in plugins.sidebarSections" :key="section.key" :section="section" />
    <!-- Phone: room for the floating "New note" button under the last row. -->
    <ul class="mt-auto max-md:pb-20">
      <li>
        <SidebarItem
          :label="t('notes.sidebar.trash')"
          :count="navigation.trashNotes.length"
          :active="sameView(navigation.view, { kind: 'trash' })"
          @select="navigation.show({ kind: 'trash' })"
        >
          <template #icon><Trash2 class="size-4 text-ink-soft" aria-hidden="true" /></template>
        </SidebarItem>
      </li>
      <li>
        <RouterLink :to="{ name: 'stats' }" :class="linkClass" data-testid="sidebar-stats">
          <ChartColumn class="size-4 text-ink-soft" aria-hidden="true" />
          {{ t('stats.open') }}
        </RouterLink>
      </li>
      <li>
        <RouterLink :to="settingsHomeRoute" :class="linkClass" data-tour="settings">
          <Settings class="size-4 text-ink-soft" aria-hidden="true" />
          {{ t('settings.open') }}
        </RouterLink>
      </li>
      <li>
        <RouterLink :to="{ name: 'help' }" :class="linkClass" data-testid="sidebar-help">
          <CircleQuestionMark class="size-4 text-ink-soft" aria-hidden="true" />
          {{ t('help.open') }}
        </RouterLink>
      </li>
      <li v-if="!isPhone" class="mt-1 border-t border-line pt-1">
        <SyncIndicator compact />
      </li>
    </ul>
  </nav>
</template>
