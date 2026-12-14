/**
 * Server-side settings of the account deletion (SPEC §9). The grace period
 * and the restore window live in `@calepin/shared`.
 */

/** Session key of the sign-in of a pending account, waiting for « Cancel deletion ». */
export const accountRestoreSessionKey = 'account.restore'
