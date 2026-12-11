import { randomBytes } from 'node:crypto'
import { publicSlugBytes } from '@calepin/shared'

/**
 * A new slug of a public link: `publicSlugBytes` random bytes (128 bits)
 * from the system CSPRNG, written in base64url (`publicSlugPattern`).
 */
export function generatePublicSlug(): string {
  return randomBytes(publicSlugBytes).toString('base64url')
}
