import { planErrorCodes } from '@calepin/shared'
import DomainException from '#exceptions/domain_exception'

/** The account's plan does not include the MCP server (`PlanService.canUseMcp`). */
export class PlanMcpNotIncludedError extends DomainException {
  constructor(message: string = 'Your plan does not include the MCP server') {
    super(message, { status: 403, code: planErrorCodes.mcpNotIncluded })
  }
}
