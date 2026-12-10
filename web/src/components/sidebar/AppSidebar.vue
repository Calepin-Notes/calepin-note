<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { FolderTree, Layers, Settings, Trash2, TriangleAlert, X } from 'lucide-vue-next'
import { sameView } from '@/helpers/note_filters'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import SidebarAgents from './SidebarAgents.vue'
import SidebarItem from './SidebarItem.vue'
import SidebarNotebooks from './SidebarNotebooks.vue'
import SidebarStatuses from './SidebarStatuses.vue'
import SidebarTags from './SidebarTags.vue'

const { t } = useI18n()
const navigation = useNavigationStore()
const notebooks = useNotebooksStore()

/** Shown while conflicts remain, and while viewing them (the empty state once resolved). */
const showsConflicts = computed(
  () => navigation.conflictNotes.length > 0 || navigation.view.kind === 'conflicts'
)

const workspace = computed(() =>
  navigation.workspaceScope && navigation.workspaceId ? notebooks.byId.get(navigation.workspaceId) : undefined
)
</script>

<template>
  <nav :aria-label="t('notes.sidebar.label')" class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
    <div
      v-if="workspace"
      class="flex items-center gap-1 rounded-control bg-white py-0.5 pl-2"
      data-testid="workspace-banner"
    >
      <FolderTree class="size-4 shrink-0 text-coral-deep" aria-hidden="true" />
      <p class="min-w-0 flex-1">
        <span class="block text-xs text-cocoa-soft">{{ t('notes.sidebar.workspace') }}</span>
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
          <template #icon><Layers class="size-4 text-cocoa-soft" aria-hidden="true" /></template>
        </SidebarItem>
      </li>
      <li v-if="showsConflicts">
        <SidebarItem
          :label="t('notes.sidebar.conflicts')"
          :count="navigation.conflictNotes.length"
          :active="sameView(navigation.view, { kind: 'conflicts' })"
          @select="navigation.show({ kind: 'conflicts' })"
        >
          <template #icon><TriangleAlert class="size-4 text-coral-deep" aria-hidden="true" /></template>
        </SidebarItem>
      </li>
    </ul>
    <SidebarNotebooks />
    <SidebarStatuses />
    <SidebarTags />
    <SidebarAgents />
    <ul class="mt-auto">
      <li>
        <SidebarItem
          :label="t('notes.sidebar.trash')"
          :count="navigation.trashNotes.length"
          :active="sameView(navigation.view, { kind: 'trash' })"
          @select="navigation.show({ kind: 'trash' })"
        >
          <template #icon><Trash2 class="size-4 text-cocoa-soft" aria-hidden="true" /></template>
        </SidebarItem>
      </li>
      <li>
        <RouterLink
          :to="{ name: 'settings' }"
          class="flex min-h-7 pointer-coarse:min-h-11 items-center gap-1.5 rounded-control pl-1.5 text-ui text-cocoa transition-colors hover:bg-selected/50"
        >
          <Settings class="size-4 text-cocoa-soft" aria-hidden="true" />
          {{ t('settings.open') }}
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>
