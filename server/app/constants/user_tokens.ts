export const userTokenTypes = ['email_verification', 'password_reset', 'email_change'] as const
export type UserTokenType = (typeof userTokenTypes)[number]
