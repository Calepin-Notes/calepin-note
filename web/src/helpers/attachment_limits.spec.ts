import { expect, test } from 'vitest'
import { freeAttachmentLimits } from '@calepin/shared'
import { attachmentLimitsOf, parseAttachmentLimits } from './attachment_limits'

const limits = { maxFileBytes: 10, storageQuotaBytes: 200 }

test('reads the limits of the account, and those of the free plan when it has none', () => {
  expect(attachmentLimitsOf({ attachmentLimits: limits })).toEqual(limits)
  expect(attachmentLimitsOf({})).toEqual(freeAttachmentLimits)
  expect(attachmentLimitsOf(null)).toEqual(freeAttachmentLimits)
})

test('keeps cached limits only when both are positive whole numbers', () => {
  expect(parseAttachmentLimits({ ...limits, other: 1 })).toEqual(limits)
  const unreadable = [
    undefined,
    null,
    'x',
    {},
    { maxFileBytes: 10 },
    { ...limits, maxFileBytes: 0 },
    { ...limits, storageQuotaBytes: '200' },
    { ...limits, storageQuotaBytes: 1.5 },
  ]
  for (const value of unreadable) expect(parseAttachmentLimits(value)).toBeUndefined()
})
