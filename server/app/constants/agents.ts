/**
 * Error codes of the MCP server. Agents read them in the tool result text,
 * or in the refused request (`mcpDisabled`); the apps never see them, so
 * they stay on the server.
 */
export const agentErrorCodes = {
  notebookNotFound: 'E_NOTEBOOK_NOT_FOUND',
  notebookAmbiguous: 'E_NOTEBOOK_AMBIGUOUS',
  noNotebook: 'E_NO_NOTEBOOK',
  templateNotFound: 'E_TEMPLATE_NOT_FOUND',
  staleRevision: 'E_STALE_REVISION',
  tagNameTaken: 'E_TAG_NAME_TAKEN',
  fieldTooLong: 'E_FIELD_TOO_LONG',
  tokenRevoked: 'E_TOKEN_REVOKED',
  mcpDisabled: 'E_MCP_DISABLED',
} as const
export type AgentErrorCode = (typeof agentErrorCodes)[keyof typeof agentErrorCodes]
