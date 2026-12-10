import vine from '@vinejs/vine'
import { isoDateTime } from '#validators/rules/iso_date_time'

/** Query string of `GET /api/stats/task-checks`. */
export const listTaskChecksValidator = vine.create({
  since: isoDateTime().optional(),
})
