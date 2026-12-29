import type { Component } from 'vue'
import { Circle, CircleCheck, CirclePause, CirclePlay, CircleX } from 'lucide-vue-next'
import { noteStatuses, type NoteStatus } from '@calepin/shared'

export const statusIcons: Record<NoteStatus, Component> = {
  none: Circle,
  active: CirclePlay,
  on_hold: CirclePause,
  completed: CircleCheck,
  dropped: CircleX,
}

/** Statuses offered as sidebar filters ("none" is not a filter). */
export const filterableStatuses = noteStatuses.filter((status) => status !== 'none')

/** Pastel tone of each status badge. */
export const statusTones: Record<NoteStatus, string> = {
  none: 'bg-surface',
  active: 'bg-mint',
  on_hold: 'bg-sun',
  completed: 'bg-lavender',
  dropped: 'bg-rose',
}

export function countByStatus(notes: readonly { status: NoteStatus }[]): Map<NoteStatus, number> {
  return new Map(
    [...Map.groupBy(notes, (note) => note.status)].map(([status, group]) => [status, group.length])
  )
}
