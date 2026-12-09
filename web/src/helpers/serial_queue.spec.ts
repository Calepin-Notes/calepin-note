import { expect, test } from 'vitest'
import { createSerialQueue } from './serial_queue'

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

test('runs a task and returns its result', async () => {
  const queue = createSerialQueue()

  await expect(queue(async () => 42)).resolves.toBe(42)
})

test('starts a task only once the previous one has finished', async () => {
  const queue = createSerialQueue()
  const steps: string[] = []

  await Promise.all([
    queue(async () => {
      steps.push('first start')
      await tick()
      steps.push('first end')
    }),
    queue(async () => {
      steps.push('second start')
      await tick()
      steps.push('second end')
    }),
  ])

  expect(steps).toEqual(['first start', 'first end', 'second start', 'second end'])
})

test('keeps going after a failed task', async () => {
  const queue = createSerialQueue()

  const failed = queue(() => Promise.reject(new Error('boom')))
  const next = queue(async () => 'next')

  await expect(failed).rejects.toThrow('boom')
  await expect(next).resolves.toBe('next')
})
