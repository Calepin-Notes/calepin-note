import type { ApplicationService } from '@adonisjs/core/types'
import PageFetchSlots from '#services/page_fetch_slots'

/**
 * Bindings of the outbound page fetch. The container builds a class anew
 * for each resolution unless told otherwise: the slots count the fetches
 * of the whole process, so every `PageFetcher` must receive the same ones.
 */
export default class PageFetchProvider {
  constructor(protected app: ApplicationService) {}

  register() {
    this.app.container.singleton(PageFetchSlots, () => new PageFetchSlots())
  }
}
