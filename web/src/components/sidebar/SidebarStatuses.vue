<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { countByStatus, filterableStatuses, statusIcons } from '@/helpers/note_status'
import { sameView } from '@/helpers/note_filters'
import { useRovingList } from '@/composables/useRovingList'
import { useNavigationStore } from '@/stores/navigation'
import SidebarItem from './SidebarItem.vue'
import SidebarSection from './SidebarSection.vue'

const { t } = useI18n()
const navigation = useNavigationStore()
const counts = computed(() => countByStatus(navigation.workspaceNotes))
const hintId = useId()
const list = ref<HTMLElement | null>(null)
const keyboard = useRovingList(list, {
  ids: ref(filterableStatuses),
  names: computed(() => filterableStatuses.map((status) => t(`notes.status.${status}`))),
  activeId: computed(() => (navigation.view.kind === 'status' ? navigation.view.status : null)),
})
const { tabbableId } = keyboard
</script>

<template>
  <SidebarSection :title="t('notes.sidebar.statuses')" collapse-id="statuses" data-tour="statuses">
    <ul
      ref="list"
      :aria-label="t('notes.sidebar.statuses')"
      :aria-describedby="hintId"
      @keydown="keyboard.onKeydown"
      @focusin="keyboard.onFocusin"
    >
      <li v-for="status in filterableStatuses" :key="status">
        <SidebarItem
          :label="t(`notes.status.${status}`)"
          :count="counts.get(status) ?? 0"
          :active="sameView(navigation.view, { kind: 'status', status })"
          :roving-id="status"
          :tabbable="status === tabbableId"
          @select="navigation.show({ kind: 'status', status })"
        >
          <template #icon
            ><component :is="statusIcons[status]" class="size-4 text-ink-soft" aria-hidden="true"
          /></template>
        </SidebarItem>
      </li>
    </ul>
    <p :id="hintId" class="sr-only">{{ t('notes.sidebar.listHint') }}</p>
  </SidebarSection>
</template>
