export const userTokenTypes = ['email_verification', 'password_reset'] as const
export type UserTokenType = (typeof userTokenTypes)[number]
