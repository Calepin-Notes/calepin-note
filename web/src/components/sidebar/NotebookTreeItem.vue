<script setup lang="ts">
import { computed, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { BadgeCheck, ChevronDown, ChevronRight } from 'lucide-vue-next'
import { countInScope, sameView } from '@/helpers/note_filters'
import { notebookIconComponent } from '@/helpers/notebook_icons'
import { pastelForId } from '@/helpers/pastel'
import { canStepInTree, subtreeHasDefault, type NotebookNode } from '@/helpers/notebook_tree'
import { useNotebookDrop } from '@/composables/useNotebookDrop'
import { useTreeItemFocus } from '@/composables/useTreeKeyboard'
import { useNavigationStore } from '@/stores/navigation'
import { useExportsStore } from '@/stores/exports'
import { useNotebooksStore } from '@/stores/notebooks'
import { useSyncStore } from '@/stores/sync'
import NotSyncedBadge from '@/components/app/NotSyncedBadge.vue'
import BaseMenu from '@/components/base/BaseMenu.vue'
import PastelTile from '@/components/base/PastelTile.vue'
import SidebarItem from './SidebarItem.vue'

interface Props {
  node: NotebookNode
  /** Place among its shown siblings (see `canStepInTree`): the first one cannot move up, the last one down. */
  isFirst?: boolean
  isLast?: boolean
}

const props = withDefaults(defineProps<Props>(), { isFirst: false, isLast: false })
const emit = defineEmits<{ action: [key: string, id: string] }>()
const { t } = useI18n()
const navigation = useNavigationStore()
const notebooks = useNotebooksStore()
const exports = useExportsStore()
const sync = useSyncStore()
const drop = useNotebookDrop(() => props.node.notebook.id)
const tabbable = useTreeItemFocus(() => props.node.notebook.id)
const idPrefix = useId()

const notebook = computed(() => props.node.notebook)
const hasChildren = computed(() => props.node.children.length > 0)
const expanded = computed(() => hasChildren.value && navigation.isExpanded(notebook.value.id))
const count = computed(() => countInScope(notebooks.noteCounts, navigation.scopeOf(notebook.value.id)))
const active = computed(() => sameView(navigation.view, { kind: 'notebook', id: notebook.value.id }))
const refused = computed(() => sync.isRefused('notebooks', notebook.value.id))
/** The tree item's name: the notebook, its badges (default, not synced), its count (not its children's). */
const labelledBy = computed(() =>
  [
    `${idPrefix}-label`,
    notebook.value.is_default ? `${idPrefix}-badge` : null,
    refused.value ? `${idPrefix}-refused` : null,
    `${idPrefix}-count`,
  ]
    .filter(Boolean)
    .join(' ')
)
const menuItems = computed(() => [
  { key: 'create', label: t('notes.notebook.newSub') },
  { key: 'edit', label: t('notes.notebook.edit') },
  { key: 'moveUp', label: t('notes.notebook.moveUp'), disabled: props.isFirst },
  { key: 'moveDown', label: t('notes.notebook.moveDown'), disabled: props.isLast },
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
const zoneClasses = { before: 'border-t-accent', after: 'border-b-accent', inside: 'border-accent' } as const
</script>

<template>
  <li
    role="treeitem"
    :data-tree-id="notebook.id"
    :data-tree-name="notebook.name"
    :aria-level="props.node.depth + 1"
    :aria-expanded="hasChildren ? expanded : undefined"
    :aria-selected="active"
    :aria-labelledby="labelledBy"
    :tabindex="tabbable ? 0 : -1"
  >
    <div
      draggable="true"
      data-tree-row
      class="rounded-control border border-transparent"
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
        :tree-id-prefix="idPrefix"
        @select="navigation.show({ kind: 'notebook', id: notebook.id })"
      >
        <template #before>
          <button
            v-if="hasChildren"
            type="button"
            tabindex="-1"
            class="relative inline-flex size-5 shrink-0 items-center justify-center rounded-tile text-ink-soft before:absolute before:-inset-1 hover:bg-hover pointer-coarse:size-8 pointer-coarse:before:-inset-1.5"
            :aria-label="
              expanded
                ? t('notes.notebook.collapse', { name: notebook.name })
                : t('notes.notebook.expand', { name: notebook.name })
            "
            @click="navigation.toggleExpanded(notebook.id)"
          >
            <component :is="expanded ? ChevronDown : ChevronRight" class="size-4" aria-hidden="true" />
          </button>
          <span v-else class="size-5 shrink-0 pointer-coarse:size-8" />
        </template>
        <template #icon>
          <PastelTile :title="t('notes.notebook.dropHint')" :color="pastelForId(notebook.id)" size="sm">
            <component :is="notebookIconComponent(notebook.icon)" class="size-3" />
          </PastelTile>
        </template>
        <template #badge>
          <span
            v-if="notebook.is_default"
            class="inline-flex shrink-0 text-ink-soft"
            :title="t('notes.notebook.isDefault')"
          >
            <BadgeCheck class="size-3.5" aria-hidden="true" />
            <span :id="`${idPrefix}-badge`" class="sr-only">{{ t('notes.notebook.isDefault') }}</span>
          </span>
          <NotSyncedBadge v-if="refused" :id="`${idPrefix}-refused`" icon-only />
        </template>
        <template #after>
          <BaseMenu
            :label="t('notes.notebook.actions', { name: notebook.name })"
            :items="menuItems"
            :tabbable="tabbable"
            @select="emit('action', $event, notebook.id)"
          />
        </template>
      </SidebarItem>
    </div>
    <ul v-if="expanded" role="group">
      <NotebookTreeItem
        v-for="child in props.node.children"
        :key="child.notebook.id"
        :node="child"
        :is-first="!canStepInTree(props.node.children, child.notebook.id, -1)"
        :is-last="!canStepInTree(props.node.children, child.notebook.id, 1)"
        @action="(key, id) => emit('action', key, id)"
      />
    </ul>
  </li>
</template>
