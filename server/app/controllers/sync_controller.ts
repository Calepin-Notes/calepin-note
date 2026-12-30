import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import {
  defaultPullLimit,
  pullIncludeActivityParam,
  pullIncludeAssistantPromptsParam,
  pullIncludeAttachmentsParam,
  pullIncludeSharesParam,
  syncClientHeader,
} from '@calepin/shared'
import { syncClientOrigin } from '#helpers/realtime'
import SyncPushService from '#services/sync_push_service'
import SyncPullService from '#services/sync_pull_service'
import { syncPullValidator, syncPushValidator } from '#validators/sync'
import SyncChangeTransformer from '#transformers/sync_change_transformer'

/**
 * Sync protocol endpoints (SPEC §6). Bodies follow the shared
 * `SyncPushResponse` and `SyncPullResponse` contracts, unwrapped.
 */
@inject()
export default class SyncController {
  constructor(
    private pushService: SyncPushService,
    private pullService: SyncPullService
  ) {}

  async push({ auth, request, serialize }: HttpContext) {
    const { mutations } = await request.validateUsing(syncPushValidator)
    const origin = syncClientOrigin(request.header(syncClientHeader))
    const results = await this.pushService.push(auth.getUserOrFail(), mutations, origin)
    return serialize.withoutWrapping({ results })
  }

  async pull({ auth, request, serialize }: HttpContext) {
    const query = await request.validateUsing(syncPullValidator)
    const page = await this.pullService.pull(auth.getUserOrFail(), {
      since: query.since ?? 0,
      limit: query.limit ?? defaultPullLimit,
      includeActivity: query[pullIncludeActivityParam] ?? false,
      includeAttachments: query[pullIncludeAttachmentsParam] ?? false,
      includeShares: query[pullIncludeSharesParam] ?? false,
      includeAssistantPrompts: query[pullIncludeAssistantPromptsParam] ?? false,
    })
    return serialize.withoutWrapping({
      changes: SyncChangeTransformer.transform(page.changes),
      next_seq: page.nextSeq,
      has_more: page.hasMore,
    })
  }
}
