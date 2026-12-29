import { afterEach, expect, test } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import type { ViewerImage } from '@/composables/usePreviewImages'
import { testI18n } from '@/test/i18n'
import ImageViewer from './ImageViewer.vue'

const images: ViewerImage[] = [
  { id: 'a', alt: 'A cat', src: 'blob:a' },
  { id: 'b', alt: '', src: 'blob:b' },
]

let wrapper: VueWrapper | null = null
afterEach(() => {
  wrapper?.unmount()
  wrapper = null
})

function mountViewer(props: { images?: ViewerImage[]; index: number | null; readOnly?: boolean }) {
  wrapper = mount(ImageViewer, {
    props: { images, ...props },
    global: { plugins: [testI18n()] },
    attachTo: document.body,
  })
  return wrapper
}

test('shows nothing while closed', () => {
  const viewer = mountViewer({ index: null })

  expect(viewer.find('img').exists()).toBe(false)
})

test('shows the image full size, its alt text being the caption (the image itself has an empty alt)', () => {
  const viewer = mountViewer({ index: 0 })

  expect(viewer.get('img').attributes()).toMatchObject({ src: 'blob:a', alt: '' })
  expect(viewer.get('h2').text()).toBe('A cat')
  expect(viewer.get('dialog').attributes('aria-labelledby')).toBe(viewer.get('h2').attributes('id'))
})

test('names an image without description', () => {
  const viewer = mountViewer({ index: 1 })

  expect(viewer.get('h2').text()).toBe('Image without description')
})

test('closes from the close button', async () => {
  const viewer = mountViewer({ index: 0 })

  await viewer.get('button[aria-label="Close"]').trigger('click')

  expect(viewer.emitted('close')).toHaveLength(1)
})

test('closes when the dialog closes itself (Escape)', async () => {
  const viewer = mountViewer({ index: 0 })

  await viewer.get('dialog').trigger('close')

  expect(viewer.emitted('close')).toHaveLength(1)
})

test('moves with the buttons and the arrow keys, wrapping around', async () => {
  const viewer = mountViewer({ index: 0 })

  await viewer.get('button[aria-label="Next image"]').trigger('click')
  await viewer.get('dialog').trigger('keydown', { key: 'ArrowLeft' })
  await viewer.get('dialog').trigger('keydown', { key: 'ArrowRight' })
  await viewer.get('dialog').trigger('keydown', { key: 'a' })

  expect(viewer.emitted('move')).toEqual([[1], [1], [1]])
})

test('says the position among several images', () => {
  const viewer = mountViewer({ index: 1 })

  expect(viewer.text()).toContain('2 of 2')
})

test('has no navigation for a single image', () => {
  const viewer = mountViewer({ images: [images[0] as ViewerImage], index: 0 })

  expect(viewer.find('button[aria-label="Next image"]').exists()).toBe(false)
  expect(viewer.text()).not.toContain('1 of 1')
})

test('asks about "this image" when it has no description', async () => {
  const viewer = mountViewer({ index: 1 })

  await viewer.get('button:not([aria-label])').trigger('click')

  expect(viewer.get('[role="alert"]').text()).toContain('Delete this image from the note')
})

test('asks for confirmation before deleting, then emits the id', async () => {
  const viewer = mountViewer({ index: 0 })

  await viewer.get('button:not([aria-label])').trigger('click')
  expect(viewer.emitted('delete')).toBeUndefined()
  expect(viewer.get('[role="alert"]').text()).toContain('Delete the image “A cat”')
  const confirm = viewer.findAll('button').find((button) => button.text() === 'Delete')
  expect(confirm?.classes()).toContain('bg-danger')
  await confirm?.trigger('click')

  expect(viewer.emitted('delete')).toEqual([['a']])
})

test('cancelling the confirmation keeps the image', async () => {
  const viewer = mountViewer({ index: 0 })
  await viewer.get('button:not([aria-label])').trigger('click')

  await viewer
    .findAll('button')
    .find((button) => button.text() === 'Cancel')
    ?.trigger('click')

  expect(viewer.emitted('delete')).toBeUndefined()
  expect(viewer.find('[role="alert"]').exists()).toBe(false)
})

test('offers no deletion in a read-only note', () => {
  const viewer = mountViewer({ index: 0, readOnly: true })

  expect(viewer.text()).not.toContain('Delete the image')
})

test('moves focus to the delete confirmation when it appears', async () => {
  const viewer = mountViewer({ index: 0 })

  await viewer.get('button:not([aria-label])').trigger('click')
  await viewer.vm.$nextTick()

  expect(document.activeElement).toBe(viewer.get('[role="alert"]').element)
})
