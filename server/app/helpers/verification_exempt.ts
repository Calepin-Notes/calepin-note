import { normalizeEmail } from '#helpers/email'

/**
 * Addresses the operator exempts from e-mail verification, from the
 * comma-separated `EMAIL_VERIFICATION_EXEMPT` variable. Kept in the
 * environment, never in the code: they are personal data.
 */
export function parseExemptEmails(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map(normalizeEmail)
    .filter((address) => address !== '')
}

/**
 * Whether features that wait for a verified address (the theme step of the
 * first entry, SPEC §8.9) let this address through without it.
 */
export function isVerificationExempt(email: string, raw: string | undefined): boolean {
  return parseExemptEmails(raw).includes(normalizeEmail(email))
}
