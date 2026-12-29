import { computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { defaultLocale, isLocale } from '@calepin/shared'
import { activityStats, notesByDay, statsNotice, tasksByDay, weekStartOf } from '@/helpers/activity_stats'
import { useLibraryStore } from '@/stores/library'
import { useStatsStore } from '@/stores/stats'
import { useLocalMidnight } from './useLocalMidnight'

/**
 * The activity statistics as the page shows them (SPEC §8.4). Notes created
 * are counted from the local library: every stored note that is not
 * permanently deleted, the ones in the trash included (they were created
 * all the same). Tasks checked come from the stats store (local cache,
 * refreshed when the page opens and after each sync that brought or sent
 * changes of notes, as the server counts the tasks from them). Weeks start
 * on the first day of the week of the app's language. "Today" follows the
 * local midnight: a tab left open overnight shows the new day.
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

  /** Moves when the server's version of a note changes here: pushed and accepted, or pulled. */
  const syncedNotes = computed(() => library.notes.reduce((last, note) => Math.max(last, note.sync_seq), 0))

  useLocalMidnight(store.refreshToday)
  onMounted(() => void store.load())
  watch(syncedNotes, () => {
    if (library.ready) void store.reload()
  })

  return {
    stats,
    isEmpty,
    notice,
    today: computed(() => store.today),
    loading: computed(() => !store.loaded),
    fetchedAt: computed(() => store.fetchedAt),
  }
}
