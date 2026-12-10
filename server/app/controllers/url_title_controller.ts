import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import UrlTitleService from '#services/url_title_service'
import { lookupUrlTitleValidator } from '#validators/url_title'

/**
 * `POST /api/url-title` (SPEC §8.2). Answers the shared `UrlTitleResponse`,
 * unwrapped; `title` is `null` whenever the page could not be read.
 */
@inject()
export default class UrlTitleController {
  constructor(private urlTitles: UrlTitleService) {}

  async show({ request, serialize }: HttpContext) {
    const { url } = await request.validateUsing(lookupUrlTitleValidator)
    const title = await this.urlTitles.lookup(url)
    return serialize.withoutWrapping({ title })
  }
}
