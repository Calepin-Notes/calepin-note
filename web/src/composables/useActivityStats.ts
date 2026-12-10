import { computed, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { defaultLocale, isLocale } from '@calepin/shared'
import { activityStats, notesByDay, statsNotice, tasksByDay, weekStartOf } from '@/helpers/activity_stats'
import { useLibraryStore } from '@/stores/library'
import { useStatsStore } from '@/stores/stats'

/**
 * The activity statistics as the page shows them (SPEC §8.4). Notes created
 * are counted from the local library: every stored note that is not
 * permanently deleted, the ones in the trash included (they were created
 * all the same). Tasks checked come from the stats store (local cache,
 * refreshed once when the page opens). Weeks start on the first day of the
 * week of the app's language.
 */
export function useActivityStats() {
  const { locale } = useI18n()
  const library = useLibraryStore()
  const store = useStatsStore()

  const weekStart = computed(() => weekStartOf(isLocale(locale.value) ? locale.value : defaultLocale))
  const noteCounts = computed(() => notesByDay(library.notes))
  const taskCounts = computed(() => tasksByDay(store.checks))
  const stats = computed(() =>
    activityStats({
      noteCounts: noteCounts.value,
      taskCounts: taskCounts.value,
      today: store.today,
      weekStart: weekStart.value,
    })
  )
  const isEmpty = computed(() => stats.value.notesCreated + stats.value.tasksChecked === 0)
  const notice = computed(() => statsNotice(store.remote, store.fetchedAt !== null))

  onMounted(() => void store.load())

  return {
    stats,
    isEmpty,
    notice,
    today: computed(() => store.today),
    loading: computed(() => !store.loaded),
    fetchedAt: computed(() => store.fetchedAt),
  }
}
