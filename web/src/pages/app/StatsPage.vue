<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeft, Flame, ListChecks, NotebookPen, Trophy } from 'lucide-vue-next'
import { useActivityStats } from '@/composables/useActivityStats'
import { useDateFormat } from '@/composables/useDateFormat'
import { activitySeries, type ActivitySeries } from '@/helpers/activity_stats'
import { mainContentId } from '@/helpers/skip_link'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseRadioGroup from '@/components/base/BaseRadioGroup.vue'
import SettingsSection from '@/components/settings/SettingsSection.vue'
import ActivityHeatmap from '@/components/stats/ActivityHeatmap.vue'
import StatTile from '@/components/stats/StatTile.vue'

/**
 * Activity statistics (SPEC §8.4): notes created and tasks checked over the
 * last 52 weeks, with streaks. Rendered inside the signed-in layout, so the
 * library and sync keep running; everything shown is read from the device.
 */
const { t } = useI18n()
const dates = useDateFormat()
const { stats, isEmpty, notice, today, loading, fetchedAt } = useActivityStats()
const series = ref<ActivitySeries>('all')

const seriesOptions = computed(() =>
  activitySeries.map((value) => ({ value, label: t(`stats.heatmap.series.${value}`) }))
)
const noticeText = computed(() =>
  notice.value
    ? t(`stats.notice.${notice.value.key}`, {
        date: fetchedAt.value ? dates.format(fetchedAt.value, 'dateTime') : '',
      })
    : ''
)
</script>

<template>
  <!-- `relative`: keeps the visually hidden texts (absolute) inside this scroller, not stretching the window. -->
  <main
    :id="mainContentId"
    tabindex="-1"
    class="relative flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-2"
    data-testid="stats-page"
  >
    <div class="flex flex-wrap items-center gap-3">
      <BaseButton variant="secondary" :to="{ name: 'home' }">
        <ArrowLeft class="size-4" aria-hidden="true" />
        {{ t('stats.backToNotes') }}
      </BaseButton>
      <h1 class="font-display text-lg font-semibold text-cocoa">{{ t('stats.title') }}</h1>
    </div>
    <p v-if="loading" class="text-cocoa-soft">{{ t('common.loading') }}</p>
    <div v-else class="flex max-w-4xl flex-col gap-3">
      <p class="text-sm text-cocoa-soft">{{ t('stats.description') }}</p>
      <ul class="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="stats-summary">
        <StatTile
          :label="t('stats.tiles.notesCreated')"
          :value="String(stats.notesCreated)"
          color="mint"
          data-stat="notes"
        >
          <NotebookPen class="size-4" aria-hidden="true" />
        </StatTile>
        <StatTile
          :label="t('stats.tiles.tasksChecked')"
          :value="String(stats.tasksChecked)"
          color="lavender"
          data-stat="tasks"
        >
          <ListChecks class="size-4" aria-hidden="true" />
        </StatTile>
        <StatTile
          :label="t('stats.tiles.currentStreak')"
          :value="t('stats.days', stats.streaks.current)"
          color="sun"
          data-stat="current-streak"
        >
          <Flame class="size-4" aria-hidden="true" />
        </StatTile>
        <StatTile
          :label="t('stats.tiles.longestStreak')"
          :value="t('stats.days', stats.streaks.longest)"
          color="rose"
          data-stat="longest-streak"
        >
          <Trophy class="size-4" aria-hidden="true" />
        </StatTile>
      </ul>
      <SettingsSection :title="t('stats.heatmap.title')">
        <p v-if="isEmpty" class="text-cocoa-soft" data-testid="stats-empty">{{ t('stats.empty') }}</p>
        <BaseRadioGroup
          v-model="series"
          :legend="t('stats.heatmap.series.legend')"
          :options="seriesOptions"
          hide-legend
        />
        <ActivityHeatmap :weeks="stats.weeks" :series="series" :today="today" />
        <BaseAlert v-if="notice?.tone === 'prominent'" data-testid="stats-notice">{{ noticeText }}</BaseAlert>
        <p v-else-if="notice" class="text-xs text-cocoa-soft" role="status" data-testid="stats-notice">
          {{ noticeText }}
        </p>
      </SettingsSection>
    </div>
  </main>
</template>
