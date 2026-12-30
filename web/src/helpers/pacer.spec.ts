import { expect, test, vi } from 'vitest'
import { createPacer, yieldToBrowser } from './pacer'

test('yields to the tasks already waiting', async () => {
  const order: string[] = []
  const waiting = new MessageChannel()
  waiting.port1.onmessage = () => {
    order.push('waiting task')
    waiting.port1.close()
  }
  waiting.port2.postMessage(null)

  await yieldToBrowser()
  order.push('work')

  expect(order).toEqual(['waiting task', 'work'])
})

test('pauses once the budget is used up, then starts a new one', async () => {
  let clock = 0
  const pause = vi.fn(async () => {})
  const pace = createPacer({ budgetMs: 10, now: () => clock, pause })

  await pace()
  clock = 9
  await pace()
  expect(pause).not.toHaveBeenCalled()

  clock = 10
  await pace()
  expect(pause).toHaveBeenCalledTimes(1)

  clock = 19
  await pace()
  expect(pause).toHaveBeenCalledTimes(1)
})
