<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { BadgeCheck, ChevronDown, ChevronRight } from 'lucide-vue-next'
import { countInScope, sameView } from '@/helpers/note_filters'
import { notebookIconComponent } from '@/helpers/notebook_icons'
import { pastelForId } from '@/helpers/pastel'
import { subtreeHasDefault, type NotebookNode } from '@/helpers/notebook_tree'
import { useNotebookDrop } from '@/composables/useNotebookDrop'
import { useNavigationStore } from '@/stores/navigation'
import { useExportsStore } from '@/stores/exports'
import { useNotebooksStore } from '@/stores/notebooks'
import BaseMenu from '@/components/base/BaseMenu.vue'
import PastelTile from '@/components/base/PastelTile.vue'
import SidebarItem from './SidebarItem.vue'

interface Props {
  node: NotebookNode
}

const props = defineProps<Props>()
const emit = defineEmits<{ action: [key: string, id: string] }>()
const { t } = useI18n()
const navigation = useNavigationStore()
const notebooks = useNotebooksStore()
const exports = useExportsStore()
const drop = useNotebookDrop(() => props.node.notebook.id)

const notebook = computed(() => props.node.notebook)
const hasChildren = computed(() => props.node.children.length > 0)
const expanded = computed(() => hasChildren.value && navigation.isExpanded(notebook.value.id))
const count = computed(() => countInScope(notebooks.noteCounts, navigation.scopeOf(notebook.value.id)))
const active = computed(() => sameView(navigation.view, { kind: 'notebook', id: notebook.value.id }))
const menuItems = computed(() => [
  { key: 'create', label: t('notes.notebook.newSub') },
  { key: 'edit', label: t('notes.notebook.edit') },
  ...(notebook.value.is_default ? [] : [{ key: 'default', label: t('notes.notebook.makeDefault') }]),
  { key: 'workspace', label: t('notes.notebook.openWorkspace') },
  // One export at a time: the items wait while another one runs.
  { key: 'exportMarkdown', label: t('export.notebook.markdown'), disabled: exports.busy },
  { key: 'exportHtml', label: t('export.notebook.html'), disabled: exports.busy },
  { key: 'copyId', label: t('common.copyId') },
  ...(subtreeHasDefault(notebooks.all, notebook.value.id)
    ? []
    : [{ key: 'delete', label: t('notes.notebook.delete'), danger: true }]),
])
const zoneClasses = { before: 'border-t-coral', after: 'border-b-coral', inside: 'border-coral' } as const
</script>

<template>
  <li>
    <div
      draggable="true"
      class="rounded-control border-2 border-transparent"
      :class="drop.zone.value ? zoneClasses[drop.zone.value] : ''"
      :style="{ paddingLeft: `${props.node.depth * 0.75}rem` }"
      data-testid="notebook-row"
      @dragstart="drop.onDragStart"
      @dragover="drop.onDragOver"
      @dragleave="drop.onDragLeave"
      @drop="drop.onDrop"
    >
      <SidebarItem
        :label="notebook.name"
        :count="count"
        :active="active"
        @select="navigation.show({ kind: 'notebook', id: notebook.id })"
      >
        <template #before>
          <button
            v-if="hasChildren"
            type="button"
            :aria-expanded="expanded"
            class="relative inline-flex size-8 shrink-0 items-center justify-center rounded-pill text-cocoa-soft before:absolute before:-inset-1.5 hover:bg-white"
            :aria-label="
              expanded
                ? t('notes.notebook.collapse', { name: notebook.name })
                : t('notes.notebook.expand', { name: notebook.name })
            "
            @click="navigation.toggleExpanded(notebook.id)"
          >
            <component :is="expanded ? ChevronDown : ChevronRight" class="size-4" aria-hidden="true" />
          </button>
          <span v-else class="size-8 shrink-0" />
        </template>
        <template #icon>
          <PastelTile :title="t('notes.notebook.dropHint')" :color="pastelForId(notebook.id)" size="sm">
            <component :is="notebookIconComponent(notebook.icon)" class="size-3" />
          </PastelTile>
        </template>
        <template v-if="notebook.is_default" #badge>
          <span class="inline-flex shrink-0 text-coral-deep" :title="t('notes.notebook.isDefault')">
            <BadgeCheck class="size-3.5" aria-hidden="true" />
            <span class="sr-only">{{ t('notes.notebook.isDefault') }}</span>
          </span>
        </template>
        <template #after>
          <BaseMenu
            :label="t('notes.notebook.actions', { name: notebook.name })"
            :items="menuItems"
            @select="emit('action', $event, notebook.id)"
          />
        </template>
      </SidebarItem>
    </div>
    <ul v-if="expanded">
      <NotebookTreeItem
        v-for="child in props.node.children"
        :key="child.notebook.id"
        :node="child"
        @action="(key, id) => emit('action', key, id)"
      />
    </ul>
  </li>
</template>
