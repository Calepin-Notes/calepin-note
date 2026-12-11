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

/** Who sends the second step of a sign-in: the account of the pending sign-in, and from where. */
export interface SignInAttempt {
  userId: string
  ip: string
}

/** One counter of wrong codes or passwords: its key and how many it accepts. */
export interface AttemptCounter {
  key: string
  requests: number
}

/**
 * A code found right on the account as it was read, not spent yet. It is
 * spent under the row lock if the account is still as it was seen.
 */
export interface CodeProof {
  userId: string
  /** The password hash of the account when the code was checked. */
  passwordHash: string
  /** The TOTP code, checked again under the lock against the last accepted step. */
  totpCode?: string
  /** The stored hash the recovery code matched: spent if it is still there. */
  recoveryHash?: string
}

/** A new set of recovery codes: in clear for the user, hashed for the account. */
export interface NewRecoveryCodes {
  codes: string[]
  hashes: string[]
}
