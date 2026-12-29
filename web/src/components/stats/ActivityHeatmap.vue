<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { activityLevels, shiftDay, type DayKey } from '@calepin/shared'
import { useDateFormat } from '@/composables/useDateFormat'
import { useScreen } from '@/composables/useScreen'
import {
  dayIso,
  hasDay,
  heatmapLevels,
  monthGroups,
  moveInHeatmap,
  positionOfDay,
  type ActivitySeries,
  type ActivityStatsDay,
  type HeatmapPosition,
} from '@/helpers/activity_stats'
import HeatmapDayStepper from './HeatmapDayStepper.vue'

/**
 * The 52-week activity grid (SPEC §8.4): a table with one column per week
 * and one row per weekday, announced as a grid. Every day names its date
 * and both counts for screen readers; one day at a time is a tab stop and
 * the arrow keys move between days. The day under the pointer or the focus
 * is spelled out under the grid, so nothing is told by colour alone. On a
 * touch screen a day is always chosen, and two 44px buttons step through
 * the days: larger squares would leave only a few weeks on a phone.
 */
interface Props {
  weeks: readonly ActivityStatsDay[][]
  series: ActivitySeries
  today: DayKey
}

/** Months spanning fewer columns keep their name for screen readers only (it would run into the next one). */
const minLabelledSpan = 3

const props = defineProps<Props>()
const { t } = useI18n()
const dates = useDateFormat()
const { coarsePointer } = useScreen()
const scroller = useTemplateRef<HTMLElement>('scroller')

const levels = computed(() => heatmapLevels(props.weeks, props.series))
const months = computed(() =>
  monthGroups(props.weeks).map((group, index, groups) => ({
    ...group,
    short: dates.format(dayIso(group.day), 'monthShort'),
    long: dates.format(dayIso(group.day), 'month'),
    // The last month has room on its right: its name always shows.
    labelled: group.span >= minLabelledSpan || index === groups.length - 1,
  }))
)
const dayLabels = computed(() =>
  props.weeks.map((week) =>
    week.map((day) =>
      t('stats.heatmap.day', {
        date: dates.format(dayIso(day.day), 'dateLong'),
        notes: t('stats.heatmap.notes', day.notes),
        tasks: t('stats.heatmap.tasks', day.tasks),
      })
    )
  )
)
/** One row per weekday, in the order of the first week. */
const rows = computed(() =>
  (props.weeks[0] ?? []).map((first, weekday) => ({
    weekday,
    short: dates.format(dayIso(first.day), 'weekdayShort'),
    long: dates.format(dayIso(first.day), 'weekday'),
  }))
)

/** The day that is the tab stop: today until the arrow keys or a click move it. */
const chosen = ref<DayKey | null>(null)
const tabStopDay = computed(() => chosen.value ?? props.today)
const tabStop = computed(
  () =>
    positionOfDay(props.weeks, tabStopDay.value) ??
    positionOfDay(props.weeks, props.today) ?? { week: 0, weekday: 0 }
)
const hovered = ref<HeatmapPosition | null>(null)
const focused = ref(false)
const shown = computed(() => {
  if (coarsePointer.value) return tabStop.value
  return hovered.value ?? (focused.value ? tabStop.value : null)
})
const detail = computed(() => (shown.value ? dayLabels.value[shown.value.week]?.[shown.value.weekday] : null))

function isTabStop(week: number, weekday: number): boolean {
  return tabStop.value.week === week && tabStop.value.weekday === weekday
}

async function onKeydown(event: KeyboardEvent): Promise<void> {
  const next = moveInHeatmap(props.weeks, tabStop.value, event.key)
  if (!next) return
  event.preventDefault()
  chosen.value = props.weeks[next.week]?.[next.weekday]?.day ?? null
  await nextTick()
  tabStopCell()?.focus()
}

function tabStopCell(): HTMLElement | null {
  return scroller.value?.querySelector<HTMLElement>('td[tabindex="0"]') ?? null
}

/** Touch: the day before or after, scrolled into view inside the grid. */
async function step(days: -1 | 1): Promise<void> {
  chosen.value = shiftDay(tabStopDay.value, days)
  await nextTick()
  tabStopCell()?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

// Phone: the grid is wider than its box and scrolls; the latest weeks show first.
onMounted(() => {
  if (scroller.value) scroller.value.scrollLeft = scroller.value.scrollWidth
})
</script>

<template>
  <div class="flex min-w-0 flex-col gap-2">
    <div
      ref="scroller"
      class="relative scroll-pr-1.5 scroll-pl-12 overflow-x-auto pr-1 pb-1"
      data-testid="activity-heatmap-scroller"
    >
      <table
        role="grid"
        class="w-max border-separate border-spacing-0.5"
        data-testid="activity-heatmap"
        @keydown="onKeydown"
        @focusin="focused = true"
        @focusout="focused = false"
        @mouseleave="hovered = null"
      >
        <caption class="sr-only">
          {{
            t('stats.heatmap.caption')
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col" class="sticky left-0 bg-surface">
              <span class="sr-only">{{ t('stats.heatmap.weekday') }}</span>
            </th>
            <th
              v-for="month in months"
              :key="month.month"
              scope="colgroup"
              :colspan="month.span"
              class="h-4 p-0 text-left text-xs leading-none font-normal whitespace-nowrap text-ink-soft"
            >
              <!-- Zero-width box: a name wider than its columns must not stretch them. -->
              <span v-if="month.labelled" class="block w-0" aria-hidden="true">{{ month.short }}</span>
              <span class="sr-only">{{ month.long }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.weekday">
            <th
              scope="row"
              class="sticky left-0 bg-surface py-0 pr-1.5 pl-0 text-left text-xs leading-none font-normal text-ink-soft"
            >
              <span aria-hidden="true">{{ row.short }}</span>
              <span class="sr-only">{{ row.long }}</span>
            </th>
            <template v-for="(week, index) in props.weeks" :key="week[0]?.day">
              <td v-if="week[row.weekday]?.future !== false" class="p-0"></td>
              <td
                v-else
                class="activity-cell p-0"
                :data-level="levels[index]?.[row.weekday]"
                :data-day="week[row.weekday]?.day"
                :tabindex="isTabStop(index, row.weekday) ? 0 : -1"
                :data-shown="(coarsePointer && isTabStop(index, row.weekday)) || undefined"
                @mouseenter="hovered = { week: index, weekday: row.weekday }"
                @click="chosen = week[row.weekday]?.day ?? null"
              >
                <span class="sr-only">{{ dayLabels[index]?.[row.weekday] }}</span>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-ink-soft">
      <HeatmapDayStepper
        v-if="coarsePointer"
        :previous="hasDay(props.weeks, shiftDay(tabStopDay, -1))"
        :next="hasDay(props.weeks, shiftDay(tabStopDay, 1))"
        @step="step"
      >
        {{ detail }}
      </HeatmapDayStepper>
      <p v-else class="min-h-4" aria-hidden="true" data-testid="activity-heatmap-detail">
        {{ detail ?? t('stats.heatmap.hint') }}
      </p>
      <p class="flex items-center gap-1" aria-hidden="true" data-testid="activity-heatmap-legend">
        {{ t('stats.heatmap.less') }}
        <span
          v-for="level in activityLevels"
          :key="level"
          class="activity-cell inline-block"
          :data-level="level - 1"
        ></span>
        {{ t('stats.heatmap.more') }}
      </p>
    </div>
  </div>
</template>
