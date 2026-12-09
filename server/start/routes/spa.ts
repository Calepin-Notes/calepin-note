import { existsSync } from 'node:fs'
import app from '@adonisjs/core/services/app'
import router from '@adonisjs/core/services/router'
// Registered before the catch-all below (Transmit routes resolve asynchronously).
import '#start/routes/realtime'

/**
 * Production: AdonisJS serves the SPA build (web/dist, copied into public/).
 * Static files are served by the static middleware; every other non-API
 * path falls back to index.html so the client router can take over.
 */
const indexHtml = app.publicPath('index.html')

router
  .get('/*', ({ request, response }) => {
    const isApiPath = request.url().startsWith('/api/') || request.url() === '/mcp'
    if (isApiPath || !existsSync(indexHtml)) {
      return response.notFound({ message: 'Not found', code: 'E_ROUTE_NOT_FOUND' })
    }
    response.header('Cache-Control', 'no-cache')
    return response.download(indexHtml)
  })
  .as('spa')
