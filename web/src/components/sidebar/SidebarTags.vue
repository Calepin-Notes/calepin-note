<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { Search } from 'lucide-vue-next'
import { sameView } from '@/helpers/note_filters'
import { countTagUses } from '@/helpers/tags'
import { useNavigationStore } from '@/stores/navigation'
import { usePaletteStore } from '@/stores/palette'
import { useSyncStore } from '@/stores/sync'
import { useTagsStore } from '@/stores/tags'
import NotSyncedBadge from '@/components/app/NotSyncedBadge.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import BaseMenu from '@/components/base/BaseMenu.vue'
import { useCopy } from '@/composables/useCopy'
import { useRovingList } from '@/composables/useRovingList'
import PastelTile from '@/components/base/PastelTile.vue'
import SidebarItem from './SidebarItem.vue'
import SidebarSection from './SidebarSection.vue'
import TagDialog from './TagDialog.vue'

const { t } = useI18n()
const navigation = useNavigationStore()
const tags = useTagsStore()
const palette = usePaletteStore()
const sync = useSyncStore()
const { copyId } = useCopy()
const editedTagId = ref<string | null>(null)
const dialogOpen = ref(false)

/** Note count per tag among the notes in scope (workspace or all). */
const counts = computed(() =>
  countTagUses(
    navigation.workspaceNotes.map((note) => note.id),
    tags.tagIdsByNote
  )
)
const visibleTags = computed(() =>
  navigation.workspaceScope ? tags.all.filter((tag) => counts.value.has(tag.id)) : tags.all
)
const hintId = useId()
const list = ref<HTMLElement | null>(null)
const keyboard = useRovingList(list, {
  ids: computed(() => visibleTags.value.map((tag) => tag.id)),
  names: computed(() => visibleTags.value.map((tag) => tag.name)),
  activeId: computed(() => (navigation.view.kind === 'tag' ? navigation.view.id : null)),
})
const { tabbableId } = keyboard

function edit(id: string) {
  editedTagId.value = id
  dialogOpen.value = true
}

const menuItems = computed(() => [
  { key: 'edit', label: t('notes.tag.edit') },
  { key: 'copyId', label: t('common.copyId') },
])
const actions: Record<string, (id: string) => void> = {
  edit,
  copyId: (id) => void copyId(id),
}
</script>

<template>
  <SidebarSection :title="t('notes.sidebar.tags')" collapse-id="tags" data-tour="tags">
    <template #action>
      <BaseIconButton :label="t('notes.sidebar.searchTags')" @click="palette.show('#')">
        <Search class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </template>
    <p v-if="visibleTags.length === 0" class="pl-2 text-sm text-ink-soft">
      {{ t('notes.sidebar.noTags') }}
    </p>
    <ul
      v-else
      ref="list"
      :aria-label="t('notes.sidebar.tags')"
      :aria-describedby="hintId"
      @keydown="keyboard.onKeydown"
      @focusin="keyboard.onFocusin"
    >
      <li v-for="tag in visibleTags" :key="tag.id">
        <SidebarItem
          :label="tag.name"
          :count="counts.get(tag.id) ?? 0"
          :active="sameView(navigation.view, { kind: 'tag', id: tag.id })"
          :roving-id="tag.id"
          :tabbable="tag.id === tabbableId"
          @select="navigation.show({ kind: 'tag', id: tag.id })"
        >
          <template #icon><PastelTile :color="tag.color" size="dot" /></template>
          <template #badge><NotSyncedBadge v-if="sync.isRefused('tags', tag.id)" icon-only /></template>
          <template #after>
            <BaseMenu
              :label="t('notes.tag.actions', { name: tag.name })"
              :items="menuItems"
              :tabbable="tag.id === tabbableId"
              @select="actions[$event]?.(tag.id)"
            />
          </template>
        </SidebarItem>
      </li>
    </ul>
    <p v-if="visibleTags.length > 0" :id="hintId" class="sr-only">{{ t('notes.sidebar.listHint') }}</p>
    <TagDialog v-model:open="dialogOpen" :tag-id="editedTagId" />
  </SidebarSection>
</template>
