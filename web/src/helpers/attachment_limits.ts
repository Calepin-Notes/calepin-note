import { freeAttachmentLimits, type AttachmentLimits, type AuthUser } from '@calepin/shared'

const isLimit = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0

/** Limits read from the cached profile, or undefined when they are missing or unreadable. */
export function parseAttachmentLimits(value: unknown): AttachmentLimits | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { maxFileBytes, storageQuotaBytes } = value as Record<string, unknown>
  return isLimit(maxFileBytes) && isLimit(storageQuotaBytes) ? { maxFileBytes, storageQuotaBytes } : undefined
}

/** What the plan of the account allows for its images; the free plan until the server said it. */
export function attachmentLimitsOf(user: Pick<AuthUser, 'attachmentLimits'> | null): AttachmentLimits {
  return user?.attachmentLimits ?? freeAttachmentLimits
}
