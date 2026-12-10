import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { useAttachmentsStore } from '@/stores/attachments'
import { usePreviewImages } from './usePreviewImages'

let wrapper: VueWrapper | null = null

beforeEach(() => setActivePinia(createPinia()))
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
  vi.restoreAllMocks()
})

function imageHtml(ids: string[]): string {
  return ids.map((id) => `<img data-attachment-id="${id}" alt="alt ${id}" tabindex="0">`).join('')
}

/** A component that holds the preview's HTML and uses the composable, like `NotePreview`. */
function mountHarness(ids: string[]) {
  const html = ref('first')
  let preview!: ReturnType<typeof usePreviewImages>
  const Harness = defineComponent({
    setup() {
      const root = ref<HTMLElement | null>(null)
      preview = usePreviewImages(root, html, ref('Not available offline'))
      return () =>
        h('div', {
          ref: root,
          innerHTML: imageHtml(ids),
          onDblclick: preview.onDoubleClick,
          onKeydown: preview.onKeydown,
        })
    },
  })
  wrapper = mount(Harness, { attachTo: document.body })
  const mounted = wrapper
  const images = () => [...mounted.element.querySelectorAll('img')]
  return { preview, html, images }
}

async function rendered(html: { value: string }): Promise<void> {
  html.value = `${html.value}!`
  await nextTick()
  await flushPromises()
}

test('gives each image the object URL of its file once mounted', async () => {
  const store = useAttachmentsStore()
  vi.spyOn(store, 'objectUrl').mockImplementation(async (id) => `blob:${id}`)

  const { images } = mountHarness(['a', 'b'])
  await flushPromises()

  expect(images().map((img) => img.getAttribute('src'))).toEqual(['blob:a', 'blob:b'])
})

test('uses an already known URL at once, with no wait', async () => {
  const store = useAttachmentsStore()
  vi.spyOn(store, 'cachedObjectUrl').mockReturnValue('blob:cached')
  const objectUrl = vi.spyOn(store, 'objectUrl')

  const { images, html } = mountHarness(['a'])
  await rendered(html)

  expect(images()[0]?.getAttribute('src')).toBe('blob:cached')
  expect(objectUrl).not.toHaveBeenCalled()
})

test('shows a placeholder state for a file that is neither stored nor reachable', async () => {
  vi.spyOn(useAttachmentsStore(), 'objectUrl').mockResolvedValue(null)

  const { images } = mountHarness(['a'])
  await flushPromises()

  const image = images()[0]
  expect(image?.hasAttribute('src')).toBe(false)
  expect(image?.dataset.state).toBe('missing')
  expect(image?.title).toBe('Not available offline')
})

test('fills a missing image in once the network is back', async () => {
  const objectUrl = vi
    .spyOn(useAttachmentsStore(), 'objectUrl')
    .mockResolvedValueOnce(null)
    .mockResolvedValue('blob:late')
  const { images } = mountHarness(['a'])
  await flushPromises()

  window.dispatchEvent(new Event('online'))
  await flushPromises()

  expect(objectUrl).toHaveBeenCalledTimes(2)
  const image = images()[0]
  expect(image?.getAttribute('src')).toBe('blob:late')
  expect(image?.hasAttribute('data-state')).toBe(false)
  expect(image?.hasAttribute('title')).toBe(false)
})

test('stops listening for the network when unmounted', async () => {
  const objectUrl = vi.spyOn(useAttachmentsStore(), 'objectUrl').mockResolvedValue(null)
  mountHarness(['a'])
  await flushPromises()
  wrapper?.unmount()
  wrapper = null

  window.dispatchEvent(new Event('online'))
  await flushPromises()

  expect(objectUrl).toHaveBeenCalledTimes(1)
})

test('opens the viewer on a double-click with every image that has its file', async () => {
  vi.spyOn(useAttachmentsStore(), 'objectUrl').mockImplementation(async (id) =>
    id === 'b' ? null : `blob:${id}`
  )
  const { preview, images } = mountHarness(['a', 'b', 'c'])
  await flushPromises()

  images()[2]?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))

  expect(preview.viewer.value?.index).toBe(1)
  expect(preview.viewer.value?.images.map((image) => image.id)).toEqual(['a', 'c'])
  expect(preview.viewer.value?.images[1]).toMatchObject({ alt: 'alt c' })
})

test('does not open the viewer for an image whose file is missing', async () => {
  vi.spyOn(useAttachmentsStore(), 'objectUrl').mockResolvedValue(null)
  const { preview, images } = mountHarness(['a'])
  await flushPromises()

  images()[0]?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))

  expect(preview.viewer.value).toBeNull()
})

test('ignores a double-click elsewhere than on an attachment image', async () => {
  vi.spyOn(useAttachmentsStore(), 'objectUrl').mockResolvedValue('blob:a')
  const { preview } = mountHarness(['a'])
  await flushPromises()

  wrapper?.element.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))

  expect(preview.viewer.value).toBeNull()
})

test('Enter or Space on a focused image opens the viewer, other keys do not', async () => {
  vi.spyOn(useAttachmentsStore(), 'objectUrl').mockResolvedValue('blob:a')
  const { preview, images } = mountHarness(['a'])
  await flushPromises()
  const press = (key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    images()[0]?.dispatchEvent(event)
    return event.defaultPrevented
  }

  expect(press('a')).toBe(false)
  expect(preview.viewer.value).toBeNull()
  expect(press('Enter')).toBe(true)
  expect(preview.viewer.value?.index).toBe(0)
  preview.close()
  expect(press(' ')).toBe(true)
  expect(preview.viewer.value).not.toBeNull()
})

test('moves between the images of the open viewer', async () => {
  vi.spyOn(useAttachmentsStore(), 'objectUrl').mockImplementation(async (id) => `blob:${id}`)
  const { preview, images } = mountHarness(['a', 'b'])
  await flushPromises()
  const first = images()[0]
  if (first) preview.open(first)

  preview.move(1)

  expect(preview.viewer.value?.index).toBe(1)
  preview.close()
  preview.move(0)
  expect(preview.viewer.value).toBeNull()
})

test('retains the shown attachments and releases them when the preview unmounts', async () => {
  const store = useAttachmentsStore()
  vi.spyOn(store, 'objectUrl').mockImplementation(async (id) => `blob:${id}`)
  const retain = vi.spyOn(store, 'retain')
  const release = vi.spyOn(store, 'release')
  mountHarness(['a', 'b'])
  await flushPromises()

  expect(retain.mock.calls.map((call) => call[0])).toEqual(['a', 'b'])
  wrapper?.unmount()
  wrapper = null

  expect(release.mock.calls.map((call) => call[0])).toEqual(['a', 'b'])
})

test('releases an attachment that a later render no longer shows', async () => {
  const store = useAttachmentsStore()
  vi.spyOn(store, 'objectUrl').mockImplementation(async (id) => `blob:${id}`)
  const release = vi.spyOn(store, 'release')
  const { html, images } = mountHarness(['a', 'b'])
  await flushPromises()

  const container = images()[0]?.parentElement
  if (container) container.innerHTML = imageHtml(['a'])
  await rendered(html)

  expect(release.mock.calls.map((call) => call[0])).toEqual(['b'])
  wrapper?.unmount()
  wrapper = null
  expect(release.mock.calls.map((call) => call[0])).toEqual(['b', 'a'])
})
