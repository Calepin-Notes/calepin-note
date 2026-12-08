import { brand } from '@calepin/shared/brand'

/**
 * One IndexedDB database per account (SPEC §5): two users on the same device
 * never share local data.
 */
export function localDatabaseName(userId: string): string {
  return `${brand.slug}-${userId}`
}
