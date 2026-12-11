<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useScreen } from '@/composables/useScreen'
import { focusIsLost } from '@/helpers/focus'
import { paneFromQuery, queryForPane, type StackPane } from '@/helpers/phone_stack'
import { findTourAnchor, type TourStep } from '@/helpers/tour'
import { useEditorStore } from '@/stores/editor'
import { useLayoutStore } from '@/stores/layout'
import { useTourStore } from '@/stores/tour'
import BaseAnchoredPopover from '@/components/base/BaseAnchoredPopover.vue'
import BaseButton from '@/components/base/BaseButton.vue'

/**
 * The short tour of the notes screen (SPEC §8.9): one popover per control,
 * with "Skip tour", "Back" and "Next" ("Done" on the last step); Escape
 * skips. Columns folded away are shown again first, and on a phone the
 * column holding the control of the step is opened.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const tour = useTourStore()
const layout = useLayoutStore()
const editor = useEditorStore()
const { isPhone } = useScreen()
const anchor = shallowRef<HTMLElement | null>(null)
const nextButton = ref<InstanceType<typeof BaseButton> | null>(null)

const counter = computed(() => t('tour.counter', { current: tour.index + 1, total: tour.steps.length }))

/** The controls of the tour live in the sidebar and the list: both are shown. */
function showColumns(): void {
  editor.focusMode = false
  if (layout.columns.sidebar.collapsed) layout.toggle('sidebar')
  if (layout.columns.list.collapsed) layout.toggle('list')
}

/** Phone: opens the column of the step, in place of the one shown. */
async function showPane(pane: StackPane): Promise<void> {
  if (!isPhone.value || paneFromQuery(route.query) === pane) return
  await router.replace({ query: queryForPane(route.query, pane) })
}

async function follow(step: TourStep | null): Promise<void> {
  if (!step) {
    anchor.value = null
    return
  }
  showColumns()
  await showPane(step.pane)
  await nextTick()
  // The tour may have moved on, or ended, while the column changed.
  if (tour.step?.id === step.id) anchor.value = findTourAnchor(document, step.anchor)
}

watch(() => tour.step, follow, { immediate: true, flush: 'post' })

/**
 * "Back" leaves the page on the first step, and the focus with it: the
 * main button takes it, so the keyboard keeps driving the tour.
 */
async function back(): Promise<void> {
  tour.back()
  await nextTick()
  if (focusIsLost(document)) (nextButton.value?.$el as HTMLElement | undefined)?.focus()
}

/** The popover closed by itself (Escape): the tour is skipped. */
function onOpenChange(isOpen: boolean): void {
  if (!isOpen && tour.active) tour.stop()
}
</script>

<template>
  <BaseAnchoredPopover
    :open="tour.active"
    :anchor="anchor"
    :title="tour.step ? t(`tour.steps.${tour.step.id}.title`) : ''"
    :counter="counter"
    :aria-label="t('tour.label')"
    data-testid="app-tour"
    :data-step="tour.step?.id"
    @update:open="onOpenChange"
  >
    <template v-if="tour.step">{{ t(`tour.steps.${tour.step.id}.body`) }}</template>
    <template #actions>
      <BaseButton variant="secondary" class="mr-auto" @click="tour.stop()">{{ t('tour.skip') }}</BaseButton>
      <BaseButton v-if="!tour.isFirst" variant="secondary" @click="back">
        {{ t('tour.back') }}
      </BaseButton>
      <BaseButton ref="nextButton" autofocus data-testid="tour-next" @click="tour.next()">
        {{ tour.isLast ? t('tour.done') : t('tour.next') }}
      </BaseButton>
    </template>
  </BaseAnchoredPopover>
</template>
