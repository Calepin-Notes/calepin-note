import { expect, test, vi } from 'vitest'
import { providerDeclarer } from './desktop_provider'

test('sends a base address to the native side', async () => {
  const send = vi.fn().mockResolvedValue(undefined)
  const declare = providerDeclarer(send)

  await declare('https://api.openai.com/v1')

  expect(send).toHaveBeenCalledExactlyOnceWith('https://api.openai.com/v1')
})

test('sends the same base only once', async () => {
  const send = vi.fn().mockResolvedValue(undefined)
  const declare = providerDeclarer(send)

  await Promise.all([declare('http://localhost:11434/v1'), declare('http://localhost:11434/v1')])

  expect(send).toHaveBeenCalledOnce()
})

test('sends a changed base again', async () => {
  const send = vi.fn().mockResolvedValue(undefined)
  const declare = providerDeclarer(send)

  await declare('https://api.openai.com/v1')
  await declare('http://localhost:11434/v1')

  expect(send.mock.calls).toEqual([['https://api.openai.com/v1'], ['http://localhost:11434/v1']])
})

test('resolves when the native side refuses the base, and sends it again next time', async () => {
  const send = vi.fn().mockRejectedValueOnce('provider URL refused').mockResolvedValue(undefined)
  const declare = providerDeclarer(send)

  await expect(declare('http://192.168.1.10/v1')).resolves.toBeUndefined()
  await declare('http://192.168.1.10/v1')

  expect(send).toHaveBeenCalledTimes(2)
})

test('keeps the newer base when an older refused declaration settles last', async () => {
  let refuse!: (reason: unknown) => void
  const send = vi
    .fn()
    .mockImplementationOnce(() => new Promise((_, reject) => (refuse = reject)))
    .mockResolvedValue(undefined)
  const declare = providerDeclarer(send)

  const older = declare('http://192.168.1.10/v1')
  await declare('https://api.openai.com/v1')
  refuse('provider URL refused')
  await older
  await declare('https://api.openai.com/v1')

  expect(send).toHaveBeenCalledTimes(2)
})
