import { computed, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { agentBlinkDurationMs, agentConnectedWindowMs, type RealtimeMessage } from '@calepin/shared'
import { connectRealtime, type RealtimeConnection } from '@/api/realtime'
import { syncClientId } from '@/api/sync'
import {
  activityEntries,
  blinkingNotes,
  connectedAgents,
  isOwnSignal,
  knownAgents,
  notesToBlink,
  pullsOnSignal,
} from '@/helpers/agent_activity'
import { useAuthStore } from './auth'
import { useLibraryStore } from './library'
import { useNavigationStore } from './navigation'
import { useNotesStore } from './notes'
import { useSyncStore } from './sync'

/** Lines of the activity panel. */
export const activityPanelLimit = 20

/** How often the « connected » state and blinks are re-evaluated (ms). */
const tickMs = 1000

/**
 * AI agents as the user sees them (SPEC §8.7): connected agents and recent
 * activity (pulled with the sync), notes blinking while an agent reads or
 * writes them (SSE signal, or a fresh pulled row), and the « unread » mark
 * cleared when the note is opened.
 */
export const useAgentsStore = defineStore('agents', () => {
  const library = useLibraryStore()
  const notes = useNotesStore()
  const navigation = useNavigationStore()
  const sync = useSyncStore()
  const auth = useAuthStore()

  const now = ref(Date.now())
  const blinkEnds = shallowRef(new Map<string, number>())
  let seenActivity = new Set<string>()
  let connection: RealtimeConnection | null = null
  let ticker: ReturnType<typeof setInterval> | null = null

  /** The account lets agents in (SPEC §8.7): off, `/mcp` refuses every call. */
  const accessEnabled = computed(() => auth.user?.mcpEnabled !== false)
  /** Every agent of the activity kept on the device, with its last call. */
  const known = computed(() => knownAgents(library.agentActivity))
  const connected = computed(() =>
    accessEnabled.value ? connectedAgents(known.value, now.value, agentConnectedWindowMs) : []
  )
  const titles = computed(() => new Map(library.notes.map((note) => [note.id, note.title])))
  const recentActivity = computed(() =>
    activityEntries(library.agentActivity, titles.value, activityPanelLimit)
  )
  const blinking = computed(() => blinkingNotes(blinkEnds.value, now.value))

  function blink(noteIds: readonly string[]): void {
    if (noteIds.length === 0) return
    const end = Date.now() + agentBlinkDurationMs
    blinkEnds.value = new Map([...blinkEnds.value, ...noteIds.map((id) => [id, end] as const)])
    now.value = Date.now()
  }

  /** Names of the tokens that signalled a call since the channel opened. */
  const signalledAgents = shallowRef<ReadonlySet<string>>(new Set())

  /** Forgets the signals heard under a token name (the name is about to be used by a new token). */
  function forgetSignal(tokenName: string): void {
    signalledAgents.value = new Set([...signalledAgents.value].filter((name) => name !== tokenName))
  }

  /** A signal of the user channel. */
  function receive(message: RealtimeMessage): void {
    if (message.type === 'agent_activity') {
      signalledAgents.value = new Set([...signalledAgents.value, message.token_name])
      if (message.note_id) blink([message.note_id])
    }
    if (message.type === 'account_changed' && !isOwnSignal(message, syncClientId)) void auth.refreshAccount()
    if (pullsOnSignal(message, syncClientId)) sync.serverChanged()
  }

  // Pulled activity: blinks for calls the SSE signal did not announce
  // (no connection), each row once.
  watch(
    () => library.agentActivity,
    (rows) => {
      blink(notesToBlink(rows, seenActivity, Date.now(), agentBlinkDurationMs))
      seenActivity = new Set(rows.map((row) => row.id))
    }
  )

  // Opening a note written by an agent clears its mark (also when the
  // agent writes again while it is open: the user sees the change).
  watch(
    () => navigation.openNote,
    (note) => {
      if (note?.agent_unread) void notes.markRead(note.id)
    }
  )

  /** Connects the user channel (signed in, library open). */
  function start(userId: string): void {
    stop()
    seenActivity = new Set(library.agentActivity.map((row) => row.id))
    connection = connectRealtime(userId, receive, () => void auth.refreshAccount())
    ticker = setInterval(() => (now.value = Date.now()), tickMs)
  }

  function stop(): void {
    connection?.close()
    connection = null
    if (ticker !== null) clearInterval(ticker)
    ticker = null
    blinkEnds.value = new Map()
    signalledAgents.value = new Set()
  }

  function isBlinking(noteId: string): boolean {
    return blinking.value.has(noteId)
  }

  return {
    now,
    accessEnabled,
    known,
    connected,
    recentActivity,
    blinking,
    signalledAgents,
    isBlinking,
    forgetSignal,
    receive,
    start,
    stop,
  }
})
