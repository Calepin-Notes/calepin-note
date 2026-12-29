<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'
import { fieldLimits } from '@/helpers/field_limits'
import { suggestTags } from '@/helpers/tags'
import { useTagsStore } from '@/stores/tags'
import BaseFuzzyText from '@/components/base/BaseFuzzyText.vue'
import TagChip from './TagChip.vue'

interface Props {
  noteId: string
  disabled?: boolean
  /** The tags and the field share a line, and the label is for screen readers (issue #308). */
  inline?: boolean
}

const props = withDefaults(defineProps<Props>(), { disabled: false, inline: false })
const { t } = useI18n()
const tags = useTagsStore()
const query = ref('')
const highlighted = ref(-1)
/** The list closes when the field loses focus (options keep it with mousedown.prevent). */
const listOpen = ref(false)
const inputId = useId()
const listId = useId()

const applied = computed(() => tags.tagsOf(props.noteId))
const suggestions = computed(() =>
  query.value.trim() ? suggestTags(tags.all, query.value, new Set(applied.value.map((tag) => tag.id))) : []
)
const expanded = computed(() => listOpen.value && suggestions.value.length > 0)

function openList() {
  listOpen.value = true
  highlighted.value = -1
}

function closeList() {
  listOpen.value = false
  highlighted.value = -1
}

function move(step: number) {
  listOpen.value = true
  const count = suggestions.value.length
  if (count > 0) highlighted.value = (highlighted.value + step + count) % count
}

/**
 * The field is free at once: what is typed while the tag is being written is
 * the next tag (issue #438). A tag that could not be written gives its name back.
 */
async function add(name: string) {
  query.value = ''
  highlighted.value = -1
  try {
    await tags.addToNotes([props.noteId], name)
  } catch (error) {
    query.value ||= name
    throw error
  }
}

async function submit() {
  await add(suggestions.value[highlighted.value]?.name ?? query.value)
}
</script>

<template>
  <div
    class="flex"
    :class="
      props.inline ? 'min-h-7 flex-wrap items-center gap-1.5 pointer-coarse:min-h-11' : 'flex-col gap-1'
    "
  >
    <label :for="inputId" class="text-xs font-semibold text-ink-soft" :class="{ 'sr-only': props.inline }">{{
      t('notes.editor.tags')
    }}</label>
    <ul v-if="applied.length > 0" class="flex flex-wrap gap-1.5" data-testid="note-tags">
      <li v-for="tag in applied" :key="tag.id">
        <TagChip :tag="tag">
          <button
            v-if="!props.disabled"
            type="button"
            class="relative -mr-1 inline-flex size-5 items-center justify-center rounded-pill before:absolute before:-inset-3 hover:bg-surface/60"
            :aria-label="t('notes.editor.removeTag', { name: tag.name })"
            @click="tags.removeFromNote(props.noteId, tag.id)"
          >
            <X class="size-3" aria-hidden="true" />
          </button>
        </TagChip>
      </li>
    </ul>
    <div v-if="!props.disabled" class="relative" :class="{ 'min-w-28 flex-1': props.inline }">
      <input
        :id="inputId"
        v-model="query"
        role="combobox"
        autocomplete="off"
        :maxlength="fieldLimits.tagName"
        :placeholder="t('notes.editor.tagInput')"
        :aria-expanded="expanded"
        :aria-controls="listId"
        :aria-activedescendant="highlighted >= 0 ? `${listId}-${highlighted}` : undefined"
        class="min-h-7 pointer-coarse:min-h-11 w-full rounded-control border border-control bg-surface px-3 text-sm"
        @input="openList"
        @focus="listOpen = true"
        @blur="closeList"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="submit"
        @keydown.escape="query = ''"
      />
      <ul
        v-show="expanded"
        :id="listId"
        role="listbox"
        :aria-label="t('notes.editor.tagSuggestions')"
        class="absolute z-10 mt-1 w-full min-w-48 rounded-control border border-line bg-surface p-1"
      >
        <li
          v-for="(tag, index) in suggestions"
          :id="`${listId}-${index}`"
          :key="tag.id"
          role="option"
          :aria-selected="index === highlighted"
          class="flex min-h-7 pointer-coarse:min-h-11 cursor-pointer items-center rounded-tile px-3 text-sm -outline-offset-2 aria-selected:bg-surface-muted aria-selected:outline-2 aria-selected:outline-accent-strong hover:bg-hover"
          @mousedown.prevent="add(tag.name)"
        >
          #<BaseFuzzyText :text="tag.name" :query="query" />
        </li>
      </ul>
    </div>
  </div>
</template>
