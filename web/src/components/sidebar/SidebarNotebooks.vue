<script setup lang="ts">
import { useCopy } from '@/composables/useCopy'
import { computed, provide, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, Search } from 'lucide-vue-next'
import { buildTree, canStepInTree, visibleTreeIds } from '@/helpers/notebook_tree'
import { useExport } from '@/composables/useExport'
import { useNotebookReorder } from '@/composables/useNotebookReorder'
import { treeItemFocusKey, useTreeKeyboard } from '@/composables/useTreeKeyboard'
import { useLayoutStore } from '@/stores/layout'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import { usePaletteStore } from '@/stores/palette'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import ExportNotice from '@/components/export/ExportNotice.vue'
import NotebookDialog from './NotebookDialog.vue'
import NotebookTreeItem from './NotebookTreeItem.vue'
import SidebarSection from './SidebarSection.vue'

/** Names the folded state kept on the device. */
const sectionId = 'notebooks'
const { t } = useI18n()
const layout = useLayoutStore()
const navigation = useNavigationStore()
const palette = usePaletteStore()
const notebooks = useNotebooksStore()
const { exportNotebook } = useExport()

const tree = computed(() =>
  buildTree(notebooks.all, navigation.workspaceScope ? navigation.workspaceId : null)
)
const dialog = ref({ open: false, notebookId: null as string | null, parentId: null as string | null })
const hintId = useId()
const treeRoot = ref<HTMLElement | null>(null)
const keyboard = useTreeKeyboard(treeRoot, {
  visibleIds: computed(() => visibleTreeIds(tree.value, navigation.isExpanded)),
  activeId: computed(() => (navigation.view.kind === 'notebook' ? navigation.view.id : null)),
  select: (id) => navigation.show({ kind: 'notebook', id }),
  setExpanded: (id, expanded) => {
    if (navigation.isExpanded(id) !== expanded) navigation.toggleExpanded(id)
  },
  move: (id, direction) => void reorder.step(id, direction),
})
provide(treeItemFocusKey, { tabbableId: keyboard.tabbableId })
const reorder = useNotebookReorder(keyboard.focusRow, () => tree.value)
const deleting = ref<{ open: boolean; id: string | null }>({ open: false, id: null })
const deletingName = computed(() =>
  deleting.value.id ? (notebooks.byId.get(deleting.value.id)?.name ?? '') : ''
)

const { copyId } = useCopy()

const actions: Record<string, (id: string) => void> = {
  create: (id) => (dialog.value = { open: true, notebookId: null, parentId: id }),
  edit: (id) => (dialog.value = { open: true, notebookId: id, parentId: null }),
  default: (id) => void notebooks.makeDefault(id),
  workspace: (id) => navigation.enterWorkspace(id),
  delete: (id) => (deleting.value = { open: true, id }),
  exportMarkdown: (id) => void exportNotebook(id, 'markdown'),
  exportHtml: (id) => void exportNotebook(id, 'html'),
  copyId: (id) => void copyId(id),
  moveUp: (id) => void reorder.step(id, -1),
  moveDown: (id) => void reorder.step(id, 1),
}

function onAction(key: string, id: string) {
  actions[key]?.(id)
}

function onSaved(id: string) {
  // A notebook created from a folded section shows in the tree.
  if (layout.isSectionCollapsed(sectionId)) layout.toggleSection(sectionId)
  if (!dialog.value.notebookId) navigation.show({ kind: 'notebook', id })
}
</script>

<template>
  <SidebarSection :title="t('notes.sidebar.notebooks')" :collapse-id="sectionId">
    <template #action>
      <BaseIconButton :label="t('notes.sidebar.searchNotebooks')" @click="palette.show('/')">
        <Search class="size-4" aria-hidden="true" />
      </BaseIconButton>
      <BaseIconButton
        :label="t('notes.sidebar.newNotebook')"
        data-tour="new-notebook"
        @click="
          dialog = {
            open: true,
            notebookId: null,
            parentId: navigation.workspaceScope ? navigation.workspaceId : null,
          }
        "
      >
        <Plus class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </template>
    <ul
      ref="treeRoot"
      role="tree"
      :aria-label="t('notes.sidebar.notebooks')"
      :aria-describedby="hintId"
      data-testid="notebook-tree"
      @keydown="keyboard.onKeydown"
      @focusin="keyboard.onFocusin"
    >
      <NotebookTreeItem
        v-for="node in tree"
        :key="node.notebook.id"
        :node="node"
        :is-first="!canStepInTree(tree, node.notebook.id, -1)"
        :is-last="!canStepInTree(tree, node.notebook.id, 1)"
        @action="onAction"
      />
    </ul>
    <p :id="hintId" class="sr-only">{{ t('notes.notebook.treeHint') }}</p>
    <p class="sr-only" role="status" data-testid="notebook-tree-status">{{ reorder.announcement.value }}</p>
  </SidebarSection>
  <!-- Outside the section: the notice and the dialogs also show while it is folded. -->
  <ExportNotice :scopes="['notebook']" />
  <NotebookDialog
    v-model:open="dialog.open"
    :notebook-id="dialog.notebookId"
    :parent-id="dialog.parentId"
    @saved="onSaved"
  />
  <ConfirmDialog
    v-model:open="deleting.open"
    danger
    :title="t('notes.notebook.deleteTitle')"
    :body="t('notes.notebook.deleteBody', { name: deletingName })"
    :confirm-label="t('notes.confirm.delete')"
    :cancel-label="t('notes.confirm.cancel')"
    @confirm="deleting.id && notebooks.remove(deleting.id)"
  />
</template>
