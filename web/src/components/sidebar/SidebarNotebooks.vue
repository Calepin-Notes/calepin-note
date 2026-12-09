<script setup lang="ts">
import { useCopy } from '@/composables/useCopy'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'
import { buildTree } from '@/helpers/notebook_tree'
import { useExport } from '@/composables/useExport'
import { useNavigationStore } from '@/stores/navigation'
import { useNotebooksStore } from '@/stores/notebooks'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import ExportNotice from '@/components/export/ExportNotice.vue'
import NotebookDialog from './NotebookDialog.vue'
import NotebookTreeItem from './NotebookTreeItem.vue'
import SidebarSection from './SidebarSection.vue'

const { t } = useI18n()
const navigation = useNavigationStore()
const notebooks = useNotebooksStore()
const { exportNotebook } = useExport()

const tree = computed(() =>
  buildTree(notebooks.all, navigation.workspaceScope ? navigation.workspaceId : null)
)
const dialog = ref({ open: false, notebookId: null as string | null, parentId: null as string | null })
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
}

function onAction(key: string, id: string) {
  actions[key]?.(id)
}

function onSaved(id: string) {
  if (!dialog.value.notebookId) navigation.show({ kind: 'notebook', id })
}
</script>

<template>
  <SidebarSection :title="t('notes.sidebar.notebooks')">
    <template #action>
      <BaseIconButton
        :label="t('notes.sidebar.newNotebook')"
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
    <ExportNotice :scopes="['notebook']" />
    <ul data-testid="notebook-tree">
      <NotebookTreeItem v-for="node in tree" :key="node.notebook.id" :node="node" @action="onAction" />
    </ul>
    <NotebookDialog
      v-model:open="dialog.open"
      :notebook-id="dialog.notebookId"
      :parent-id="dialog.parentId"
      @saved="onSaved"
    />
    <ConfirmDialog
      v-model:open="deleting.open"
      :title="t('notes.notebook.deleteTitle')"
      :body="t('notes.notebook.deleteBody', { name: deletingName })"
      :confirm-label="t('notes.confirm.delete')"
      :cancel-label="t('notes.confirm.cancel')"
      @confirm="deleting.id && notebooks.remove(deleting.id)"
    />
  </SidebarSection>
</template>
