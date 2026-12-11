<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { countByStatus, filterableStatuses, statusIcons } from '@/helpers/note_status'
import { sameView } from '@/helpers/note_filters'
import { useNavigationStore } from '@/stores/navigation'
import SidebarItem from './SidebarItem.vue'
import SidebarSection from './SidebarSection.vue'

const { t } = useI18n()
const navigation = useNavigationStore()
const counts = computed(() => countByStatus(navigation.workspaceNotes))
</script>

<template>
  <SidebarSection :title="t('notes.sidebar.statuses')" collapse-id="statuses" data-tour="statuses">
    <ul>
      <li v-for="status in filterableStatuses" :key="status">
        <SidebarItem
          :label="t(`notes.status.${status}`)"
          :count="counts.get(status) ?? 0"
          :active="sameView(navigation.view, { kind: 'status', status })"
          @select="navigation.show({ kind: 'status', status })"
        >
          <template #icon
            ><component :is="statusIcons[status]" class="size-4 text-cocoa-soft" aria-hidden="true"
          /></template>
        </SidebarItem>
      </li>
    </ul>
  </SidebarSection>
</template>
