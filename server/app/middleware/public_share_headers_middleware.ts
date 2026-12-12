import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import { publicShareHeaders } from '#constants/shares'

/**
 * First middleware of the public link routes: every answer, errors and
 * rate-limit refusals included, tells search engines not to index it and
 * caches not to keep it. A handler may relax the cache policy for what it
 * serves (the images are revalidated instead).
 */
export default class PublicShareHeadersMiddleware {
  async handle({ response }: HttpContext, next: NextFn) {
    response.header(publicShareHeaders.robots.name, publicShareHeaders.robots.value)
    response.header(publicShareHeaders.cacheControl.name, publicShareHeaders.cacheControl.value)
    return next()
  }
}
