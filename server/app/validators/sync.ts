import vine from '@vinejs/vine'
import {
  maxPullLimit,
  maxPushMutations,
  pullIncludeActivityParam,
  pullIncludeAssistantPromptsParam,
  pullIncludeAttachmentsParam,
  pullIncludeSharesParam,
  syncEntities,
  syncOps,
} from '@calepin/shared'

/**
 * Envelope of a push (SPEC §6). The entity payload (`data`) is checked
 * per mutation by the entity validators: a bad payload rejects one
 * mutation, a bad envelope the whole request (422).
 */
export const syncPushValidator = vine.create({
  mutations: vine
    .array(
      vine.object({
        mutation_id: vine.string().uuid(),
        entity: vine.enum(syncEntities),
        op: vine.enum(syncOps),
        id: vine.string().uuid(),
        base_revision: vine.number({ strict: true }).withoutDecimals().min(0).nullable(),
        data: vine.object({}).allowUnknownProperties(),
        // Read by `parseLoggedTaskChecks`: a bad value never refuses the push.
        task_checks: vine.any().optional(),
      })
    )
    .maxLength(maxPushMutations),
})

/**
 * Query string of a pull: cursor, page size and whether the optional
 * tables are wanted (`pullIncludeActivityParam`,
 * `pullIncludeAttachmentsParam`, `pullIncludeSharesParam`,
 * `pullIncludeAssistantPromptsParam`).
 */
export const syncPullValidator = vine.create({
  [pullIncludeActivityParam]: vine.boolean().optional(),
  [pullIncludeAttachmentsParam]: vine.boolean().optional(),
  [pullIncludeSharesParam]: vine.boolean().optional(),
  [pullIncludeAssistantPromptsParam]: vine.boolean().optional(),
  since: vine.number().withoutDecimals().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  limit: vine.number().withoutDecimals().range([1, maxPullLimit]).optional(),
})
