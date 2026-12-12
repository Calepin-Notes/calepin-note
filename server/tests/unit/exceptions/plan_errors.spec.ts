import { test } from '@japa/runner'
import { planErrorCodes } from '@calepin/shared'
import { PlanMcpNotIncludedError } from '#exceptions/plan_errors'

test.group('Plan entitlement errors', () => {
  test('MCP access missing from the plan is a 403 with its code', ({ assert }) => {
    const error = new PlanMcpNotIncludedError()

    assert.equal(error.status, 403)
    assert.equal(error.code, planErrorCodes.mcpNotIncluded)
  })
})
