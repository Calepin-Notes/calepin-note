/** Error codes of plan entitlements (`{ message, code }` bodies). */
export const planErrorCodes = {
  /** HTTP 403: the account's plan does not include the MCP server. */
  mcpNotIncluded: 'E_PLAN_MCP_NOT_INCLUDED',
} as const
export type PlanErrorCode = (typeof planErrorCodes)[keyof typeof planErrorCodes]
