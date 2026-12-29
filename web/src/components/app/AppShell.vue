<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { focusIsLost } from '@/helpers/focus'
import { columnBounds, narrowColumnMax, type ColumnId } from '@/helpers/layout'
import { allowsNewNotes } from '@/helpers/note_filters'
import { focusMainIfLost, mainContentColumn, mainContentId, type ShellColumn } from '@/helpers/skip_link'
import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts'
import { useTrayNewNote } from '@/composables/useTrayNewNote'
import { usePhoneStack } from '@/composables/usePhoneStack'
import { useScreen } from '@/composables/useScreen'
import { useWindowWidth } from '@/composables/useWindowWidth'
import { useAuthStore } from '@/stores/auth'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useNavigationStore } from '@/stores/navigation'
import { useOnboardingStore } from '@/stores/onboarding'
import { useWhatsNewStore } from '@/stores/whats_new'
import NoteList from '@/components/notes/NoteList.vue'
import NewNoteFab from '@/components/notes/NewNoteFab.vue'
import NotePanel from '@/components/notes/NotePanel.vue'
import SidebarHeader from '@/components/sidebar/SidebarHeader.vue'
import AppSidebar from '@/components/sidebar/AppSidebar.vue'
import TemplatePicker from '@/components/templates/TemplatePicker.vue'
import ColumnHeaderButton from './ColumnHeaderButton.vue'
import ColumnResizer from './ColumnResizer.vue'
import CommandPalette from './CommandPalette.vue'
import FoldedSidebarControls from './FoldedSidebarControls.vue'
import AppTour from '@/components/onboarding/AppTour.vue'
import OnboardingWizard from '@/components/onboarding/OnboardingWizard.vue'
import WhatsNewNotice from '@/components/whats_new/WhatsNewNotice.vue'

/**
 * Three resizable, collapsible columns: sidebar, note list, note (SPEC §8.1).
 * On a phone, one column at a time, stacked: sidebar, list, then editor.
 * In a narrow window of the desktop app, two: the list, or the sidebar in its
 * place, beside the note (issue #339).
 * The keyboard shortcuts, the command palette and the template picker live
 * here, with the notes screen: other pages of the signed-in layout (settings)
 * never trigger them. So do the first-launch assistant, opened once per
 * account on the first entry here (SPEC §8.9), the tour of this screen, the
 * notice after an update and the "New note" item of the desktop tray icon (SPEC §8.10).
 */
const { t } = useI18n()
useKeyboardShortcuts()
useTrayNewNote()
const layout = useLayoutStore()
const navigation = useNavigationStore()
const editor = useEditorStore()
const { isPhone } = useScreen()
const stack = usePhoneStack(isPhone)
const onboarding = useOnboardingStore()
const whatsNew = useWhatsNewStore()
const auth = useAuthStore()
let left = false
onBeforeUnmount(() => (left = true))
onMounted(async () => {
  // The profile of the device may be older than what was seen on another one.
  await auth.whenSessionChecked()
  if (left || !auth.user) return
  whatsNew.start()
  onboarding.openIfNeeded()
})

/** Distraction-free mode hides both columns without forgetting their state (SPEC §8.1). */
const showsSidebar = computed(() =>
  isPhone.value ? stack.pane.value === 'sidebar' : !editor.focusMode && !layout.isCollapsed('sidebar')
)
const showsList = computed(() =>
  isPhone.value ? stack.pane.value === 'list' : !editor.focusMode && !layout.isCollapsed('list')
)
const showsEditor = computed(() => !isPhone.value || stack.pane.value === 'editor')
/** Phone: the "New note" button floats over the notebooks and the list. */
const showsNewNote = computed(
  () => isPhone.value && !showsEditor.value && !navigation.selecting && allowsNewNotes(navigation.view)
)
/** The notice after an update waits outside distraction-free mode and, on a phone, outside the note. */
const showsWhatsNew = computed(
  () => !editor.focusMode && !navigation.selecting && !(isPhone.value && showsEditor.value)
)
const windowWidth = useWindowWidth()
/** Widest a column can be: a narrow window keeps room for the note. */
const maxWidth = (column: ColumnId) =>
  layout.isNarrow ? narrowColumnMax(column, windowWidth.value) : columnBounds[column].max
const columnWidth = (column: ColumnId) => Math.min(layout.columns[column].width, maxWidth(column))

/** Narrow window: the view chosen in the sidebar shows its list. */
watch(
  () => navigation.viewRequests,
  () => {
    if (layout.isNarrow) layout.show('list')
  }
)
const sidebarColumn = useTemplateRef('sidebarColumn')
/** Narrow window: the button that swaps the sidebar and the list goes away with its column. */
watch(
  () => layout.isNarrow && showsSidebar.value,
  (opened) => {
    if (!layout.isNarrow || !focusIsLost(document)) return
    if (opened) sidebarColumn.value?.focus()
    else focusMainIfLost()
  },
  { flush: 'post' }
)

/** Where the skip link lands: the id and a programmatic focus stop for that column only. */
const mainColumn = computed(() => mainContentColumn(isPhone.value ? stack.pane.value : null, showsList.value))
const skipTarget = (column: ShellColumn) =>
  mainColumn.value === column ? { id: mainContentId, tabindex: -1 } : {}

/**
 * Distraction-free mode belongs to the editor: on a phone it ends as the
 * stack leaves the editor, else it would keep hiding the phone's header (and
 * its account menu) over the list and the sidebar.
 */
watch(
  () => editor.focusMode && isPhone.value && stack.pane.value !== 'editor',
  (outsideEditor) => {
    if (outsideEditor) editor.focusMode = false
  },
  { immediate: true }
)
</script>

<template>
  <div
    class="flex min-h-0 min-w-0 flex-1 flex-col max-md:relative md:flex-row"
    :data-pane="isPhone ? stack.pane.value : null"
  >
    <aside
      v-if="showsSidebar"
      ref="sidebarColumn"
      :tabindex="layout.isNarrow ? -1 : undefined"
      v-bind="skipTarget('sidebar')"
      class="flex min-h-0 shrink-0 flex-col bg-surface-muted px-2 py-2 max-md:flex-1 max-md:overflow-y-auto max-md:py-1 md:w-(--width)"
      :style="{ '--width': `${columnWidth('sidebar')}px` }"
      data-testid="sidebar-column"
    >
      <SidebarHeader v-if="!isPhone" />
      <AppSidebar />
    </aside>
    <ColumnResizer
      v-if="showsSidebar && !isPhone"
      :label="t('notes.layout.resizeSidebar')"
      :width="columnWidth('sidebar')"
      :min="columnBounds.sidebar.min"
      :max="maxWidth('sidebar')"
      @resize="layout.resize('sidebar', $event)"
    />
    <section
      v-if="showsList"
      v-bind="skipTarget('list')"
      :aria-label="t('notes.list.label')"
      class="flex min-h-0 shrink-0 flex-col gap-1 bg-panel pt-2 max-md:flex-1 max-md:pt-1 md:w-(--width)"
      :style="{ '--width': `${columnWidth('list')}px` }"
      data-testid="list-column"
    >
      <!-- They open the row of "New note" (issue #313) or, on a phone, the title's. -->
      <NoteList>
        <template #header-start>
          <ColumnHeaderButton column="sidebar" :stacked="isPhone" @back="stack.back" />
          <FoldedSidebarControls v-if="!isPhone && !showsSidebar" />
        </template>
      </NoteList>
    </section>
    <ColumnResizer
      v-if="showsList && !isPhone"
      :label="t('notes.layout.resizeList')"
      :width="columnWidth('list')"
      :min="columnBounds.list.min"
      :max="maxWidth('list')"
      @resize="layout.resize('list', $event)"
    />
    <section
      v-if="showsEditor"
      v-bind="skipTarget('editor')"
      :aria-label="t('notes.editor.label')"
      class="flex min-h-0 min-w-0 flex-1 flex-col gap-2 bg-surface px-3 py-2 max-md:pt-1 md:px-4"
      data-testid="editor-column"
    >
      <!-- The button of the note list opens the editor's header row (issue #308). -->
      <NotePanel>
        <template v-if="isPhone || !editor.focusMode" #header-start>
          <ColumnHeaderButton column="list" :stacked="isPhone" @back="stack.back" />
          <FoldedSidebarControls v-if="!isPhone && !showsSidebar && !showsList" />
        </template>
      </NotePanel>
    </section>
    <NewNoteFab v-if="showsNewNote" />
    <WhatsNewNotice v-if="showsWhatsNew" />
    <CommandPalette />
    <TemplatePicker />
    <OnboardingWizard />
    <AppTour />
  </div>
</template>
