import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { useLocalDatabase } from '@/db/session'
import { TEST_USER_ID } from '@/db/test_database'
import { promptLimits } from '@/helpers/assistant_prompts'
import { eventually, startTestLibrary } from '@/test/library'
import { useAssistantPromptsStore } from './assistant_prompts'
import { useLibraryStore } from './library'

beforeEach(async () => {
  await startTestLibrary()
})
afterEach(() => useLibraryStore().stop())

const storageKey = `assistant.prompts.${TEST_USER_ID}`
const id = (n: number) => `0190c0de-0000-7000-8000-00000000000${n}`
const keepOnDevice = (prompts: unknown) => localStorage.setItem(storageKey, JSON.stringify(prompts))
const names = () => useAssistantPromptsStore().all.map((prompt) => prompt.name)
const pending = () => useLocalDatabase().outbox.toArray()

test('adds a prompt, trimmed, in the local database with the write that will push it', async () => {
  const prompts = useAssistantPromptsStore()

  await prompts.save({ name: '  Translate ', instruction: ' Into English. ' })

  await eventually(() =>
    expect(prompts.all).toMatchObject([{ name: 'Translate', instruction: 'Into English.', revision: 0 }])
  )
  expect(await pending()).toMatchObject([{ entity: 'assistant_prompts', id: prompts.all[0]?.id }])
})

test('ignores a prompt without a name or an instruction', async () => {
  const prompts = useAssistantPromptsStore()

  await prompts.save({ name: ' ', instruction: 'x' })
  await prompts.save({ name: 'x', instruction: '' })

  expect(await useLocalDatabase().assistant_prompts.count()).toBe(0)
})

test('replaces a prompt saved again with its id, and removes one', async () => {
  const prompts = useAssistantPromptsStore()
  await prompts.save({ name: 'One', instruction: 'First' })
  await prompts.save({ name: 'Two', instruction: 'Second' })
  await eventually(() => expect(prompts.all).toHaveLength(2))
  const [one, two] = prompts.all

  await prompts.save({ id: one?.id, name: 'One bis', instruction: 'Changed' })
  await prompts.remove(two?.id ?? '')

  await eventually(() =>
    expect(prompts.all).toMatchObject([{ id: one?.id, name: 'One bis', instruction: 'Changed' }])
  )
})

test('a prompt deleted elsewhere while it was edited is not brought back', async () => {
  const prompts = useAssistantPromptsStore()
  await prompts.save({ name: 'One', instruction: 'First' })
  await eventually(() => expect(prompts.all).toHaveLength(1))
  const id = prompts.all[0]?.id ?? ''
  await prompts.remove(id)

  await prompts.save({ id, name: 'Late', instruction: 'First' })

  await eventually(() => expect(prompts.all).toEqual([]))
})

test('stops adding prompts at the limit', async () => {
  const prompts = useAssistantPromptsStore()
  for (let index = 0; index < promptLimits.count + 2; index += 1) {
    await prompts.save({ name: `Prompt ${index}`, instruction: 'x' })
  }

  await eventually(() => expect(prompts.all).toHaveLength(promptLimits.count))
  expect(prompts.canAdd).toBe(false)
})

test('brings the prompts kept on the device into the account, in their order, and forgets the old copy', async () => {
  keepOnDevice([
    { id: id(1), name: 'One', instruction: 'First' },
    { id: 'not-a-uuid', name: 'Two', instruction: 'Second' },
  ])

  await useAssistantPromptsStore().importFromDevice()

  await eventually(() => expect(names()).toEqual(['One', 'Two']))
  expect(await useLocalDatabase().assistant_prompts.get(id(1))).toBeDefined()
  expect(await useLocalDatabase().assistant_prompts.get('not-a-uuid')).toBeUndefined()
  expect(await pending()).toHaveLength(2)
  expect(localStorage.getItem(storageKey)).toBeNull()
})

test('bringing the same prompts again adds nothing', async () => {
  const kept = [
    { id: id(1), name: 'One', instruction: 'First' },
    { id: 'not-a-uuid', name: 'Two', instruction: 'Second' },
  ]
  keepOnDevice(kept)
  await useAssistantPromptsStore().importFromDevice()
  keepOnDevice(kept)

  await useAssistantPromptsStore().importFromDevice()

  expect(await useLocalDatabase().assistant_prompts.count()).toBe(2)
  expect(await pending()).toHaveLength(2)
})

test('two windows bringing them at the same time add them once', async () => {
  keepOnDevice([{ id: 'not-a-uuid', name: 'One', instruction: 'First' }])
  const prompts = useAssistantPromptsStore()

  await Promise.all([prompts.importFromDevice(), prompts.importFromDevice()])

  expect(await useLocalDatabase().assistant_prompts.count()).toBe(1)
})

test('a prompt edited or deleted since it was brought keeps its new state', async () => {
  const kept = [
    { id: id(1), name: 'One', instruction: 'First' },
    { id: id(2), name: 'Two', instruction: 'Second' },
  ]
  keepOnDevice(kept)
  const prompts = useAssistantPromptsStore()
  await prompts.importFromDevice()
  await prompts.save({ id: id(1), name: 'One bis', instruction: 'Changed' })
  await prompts.remove(id(2))
  keepOnDevice(kept)

  await prompts.importFromDevice()

  await eventually(() => expect(names()).toEqual(['One bis']))
})

test('leaves out a prompt the account already has', async () => {
  const prompts = useAssistantPromptsStore()
  await prompts.save({ name: 'One', instruction: 'First' })
  keepOnDevice([{ id: id(1), name: 'One', instruction: 'First' }])

  await prompts.importFromDevice()

  expect(await useLocalDatabase().assistant_prompts.count()).toBe(1)
})

test('nothing kept on the device: nothing is written', async () => {
  await useAssistantPromptsStore().importFromDevice()

  expect(await pending()).toEqual([])
})
