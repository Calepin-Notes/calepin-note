import { test } from '@japa/runner'
import { setupHttpGroup } from '#tests/utils/http'
import { UserFactory } from '#database/factories/user_factory'
import { NotebookFactory } from '#database/factories/notebook_factory'
import { callTool, connectAgent, createAgentToken } from '#tests/utils/agents'

test.group('MCP: smoke', (group) => {
  setupHttpGroup(group)

  test('an agent lists its tools and notebooks', async ({ assert }) => {
    const user = await UserFactory.create()
    await NotebookFactory.merge({ userId: user.id, name: 'Inbox' }).create()
    const { secret } = await createAgentToken(user)
    const agent = await connectAgent(secret)

    const { tools } = await agent.listTools()
    const { data } = await callTool(agent, 'list_notebooks')

    assert.includeMembers(
      tools.map((tool) => tool.name),
      ['search_notes', 'create_note', 'trash_note']
    )
    assert.deepEqual(
      data.notebooks.map((notebook: { name: string }) => notebook.name),
      ['Inbox']
    )
    await agent.close()
  })
})
