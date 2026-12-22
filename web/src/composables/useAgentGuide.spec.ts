import { afterEach, expect, test, vi } from 'vitest'
import { withSetup } from '@/test/components'
import { eventually } from '@/test/library'
import * as guides from '@/onboarding/guides'
import { useAgentGuide } from './useAgentGuide'

afterEach(() => vi.restoreAllMocks())

test('loads the guide of the interface language and renders it without its title', async () => {
  const { result } = withSetup(() => useAgentGuide())
  expect(result.state.value).toBe('loading')
  expect(result.html.value).toBe('')

  await eventually(() => expect(result.state.value).toBe('ready'))

  expect(result.title.value).toBe('Plan with your agent')
  expect(result.html.value).toContain('<h2')
  expect(result.html.value).not.toContain('<h1')
  expect(result.html.value).toContain('Connect your agent')
})

test('never renders markup of the guide as live script', async () => {
  vi.spyOn(guides, 'loadGuide').mockResolvedValue('# T\n\n<script>alert(1)</script>\n\nSafe')
  const { result } = withSetup(() => useAgentGuide())

  await eventually(() => expect(result.state.value).toBe('ready'))

  expect(result.html.value).not.toContain('<script')
  expect(result.html.value).toContain('Safe')
})

test('reports a failed load, and loads again on demand', async () => {
  const load = vi.spyOn(guides, 'loadGuide').mockRejectedValueOnce(new Error('offline'))
  const { result } = withSetup(() => useAgentGuide())
  await eventually(() => expect(result.state.value).toBe('failed'))

  load.mockResolvedValue('# Guide\n\nText')
  await result.load()

  expect(result.state.value).toBe('ready')
  expect(result.title.value).toBe('Guide')
})

test('loads the guide asked for', async () => {
  const { result } = withSetup(() => useAgentGuide('context'))

  await eventually(() => expect(result.state.value).toBe('ready'))

  expect(result.title.value).toBe('One place for the context of your projects')
  expect(result.html.value).toContain('<table')
})
