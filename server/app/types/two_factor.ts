/** Sign-in waiting for its second step, as kept in the session. */
export interface PendingSignIn {
  userId: string
  /** Unix time, in seconds, at which the password was accepted. */
  startedAt: number
}

/** Enrolment waiting for its first code, as kept in the session. */
export interface PendingSetup {
  userId: string
  /** The secret shown to the user, encrypted for this account. */
  encryptedSecret: string
  /** Unix time, in seconds, at which the secret was shown. */
  startedAt: number
}

/** Options of a TOTP code check. */
export interface TotpCheckOptions {
  /** Last time step accepted for the account: this one and the earlier ones are refused. */
  afterStep?: number | null
}
