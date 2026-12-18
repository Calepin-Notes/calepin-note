import { defineConfig } from '@adonisjs/static'
import { serializeContentSecurityPolicy } from '@calepin/shared'
import { staticFileHeaders } from '#helpers/static_headers'
import { appContentSecurityPolicy } from '#config/shield'

const contentSecurityPolicy = serializeContentSecurityPolicy(appContentSecurityPolicy)

/**
 * Configuration options to tweak the static files middleware.
 * The complete set of options are documented on the
 * official documentation website.
 *
 * https://docs.adonisjs.com/guides/static-assets
 */
const staticServerConfig = defineConfig({
  enabled: true,
  etag: true,
  lastModified: true,
  dotFiles: 'ignore',

  /**
   * `/` and `/index.html` are served here, before the router and Shield:
   * they get the same security headers (CSP included); hashed assets are
   * cached for good.
   */
  headers: (path) => staticFileHeaders(path, contentSecurityPolicy),
})

export default staticServerConfig
