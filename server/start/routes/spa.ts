import { existsSync } from 'node:fs'
import app from '@adonisjs/core/services/app'
import router from '@adonisjs/core/services/router'
import { sharedNotePathPrefix } from '@calepin/shared'
import { publicShareHeaders } from '#constants/shares'
// Registered before the catch-all below (Transmit routes resolve asynchronously).
import '#start/routes/realtime'

/**
 * Production: AdonisJS serves the SPA build (web/dist, copied into public/).
 * Static files are served by the static middleware; every other non-API
 * path falls back to index.html so the client router can take over. The
 * page of a public link (`/s/<slug>`) is kept out of search engines.
 */
const indexHtml = app.publicPath('index.html')

router
  .get('/*', ({ request, response }) => {
    if (request.url().startsWith(sharedNotePathPrefix)) {
      response.header(publicShareHeaders.robots.name, publicShareHeaders.robots.value)
    }
    const isApiPath = request.url().startsWith('/api/') || request.url() === '/mcp'
    if (isApiPath || !existsSync(indexHtml)) {
      return response.notFound({ message: 'Not found', code: 'E_ROUTE_NOT_FOUND' })
    }
    response.header('Cache-Control', 'no-cache')
    return response.download(indexHtml)
  })
  .as('spa')
