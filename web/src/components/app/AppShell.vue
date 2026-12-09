<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-vue-next'
import { columnBounds } from '@/helpers/layout'
import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import NoteList from '@/components/notes/NoteList.vue'
import NotePanel from '@/components/notes/NotePanel.vue'
import AppSidebar from '@/components/sidebar/AppSidebar.vue'
import TemplatePicker from '@/components/templates/TemplatePicker.vue'
import ColumnResizer from './ColumnResizer.vue'
import CommandPalette from './CommandPalette.vue'

/**
 * Three resizable, collapsible columns: sidebar, note list, note (SPEC §8.1).
 * The keyboard shortcuts, the command palette and the template picker live
 * here, with the notes screen: other pages of the signed-in layout (settings)
 * never trigger them.
 */
const { t } = useI18n()
useKeyboardShortcuts()
const layout = useLayoutStore()
const editor = useEditorStore()
/** Distraction-free mode hides both columns without forgetting their state (SPEC §8.1). */
const showsSidebar = computed(() => !editor.focusMode && !layout.columns.sidebar.collapsed)
const showsList = computed(() => !editor.focusMode && !layout.columns.list.collapsed)
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col gap-4 md:flex-row md:gap-0">
    <aside
      v-if="showsSidebar"
      class="flex min-h-0 shrink-0 flex-col rounded-card bg-butter p-3 md:w-(--width)"
      :style="{ '--width': `${layout.columns.sidebar.width}px` }"
      data-testid="sidebar-column"
    >
      <AppSidebar />
    </aside>
    <ColumnResizer
      v-if="showsSidebar"
      :label="t('notes.layout.resizeSidebar')"
      :width="layout.columns.sidebar.width"
      :min="columnBounds.sidebar.min"
      :max="columnBounds.sidebar.max"
      @resize="layout.resize('sidebar', $event)"
    />
    <section
      v-if="showsList"
      :aria-label="t('notes.list.label')"
      class="flex min-h-0 shrink-0 flex-col gap-2 rounded-card border-2 border-outline bg-cream p-3 md:w-(--width)"
      :style="{ '--width': `${layout.columns.list.width}px` }"
      data-testid="list-column"
    >
      <BaseIconButton
        :label="
          layout.columns.sidebar.collapsed ? t('notes.layout.showSidebar') : t('notes.layout.hideSidebar')
        "
        class="self-start"
        @click="layout.toggle('sidebar')"
      >
        <component
          :is="layout.columns.sidebar.collapsed ? PanelLeftOpen : PanelLeftClose"
          class="size-4"
          aria-hidden="true"
        />
      </BaseIconButton>
      <NoteList />
    </section>
    <ColumnResizer
      v-if="showsList"
      :label="t('notes.layout.resizeList')"
      :width="layout.columns.list.width"
      :min="columnBounds.list.min"
      :max="columnBounds.list.max"
      @resize="layout.resize('list', $event)"
    />
    <section
      :aria-label="t('notes.editor.label')"
      class="flex min-h-0 min-w-0 flex-1 flex-col gap-2 rounded-card border-2 border-outline bg-white p-4"
    >
      <BaseIconButton
        v-if="!editor.focusMode"
        :label="layout.columns.list.collapsed ? t('notes.layout.showList') : t('notes.layout.hideList')"
        class="self-start"
        @click="layout.toggle('list')"
      >
        <component
          :is="layout.columns.list.collapsed ? PanelLeftOpen : PanelLeftClose"
          class="size-4"
          aria-hidden="true"
        />
      </BaseIconButton>
      <NotePanel />
    </section>
    <CommandPalette />
    <TemplatePicker />
  </div>
</template>
