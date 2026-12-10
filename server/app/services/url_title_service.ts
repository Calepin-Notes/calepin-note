import { inject } from '@adonisjs/core'
import PageFetcher from '#services/page_fetcher'
import { decodeHtml, extractTitle } from '#helpers/page_title'

/**
 * Title of the page behind a pasted URL (SPEC §8.2). Neither the URL nor
 * the title is stored or logged.
 */
@inject()
export default class UrlTitleService {
  constructor(private fetcher: PageFetcher) {}

  /**
   * Title of the HTML page at `url`, or `null` whenever it cannot be read
   * (refused or unreachable address, not HTML, no title…): the reason is
   * never told apart, see `PageFetcher`.
   */
  async lookup(url: string): Promise<string | null> {
    const page = await this.fetcher.fetchHtml(url)
    return page ? extractTitle(decodeHtml(page.body, page.contentType)) : null
  }
}
