import { afterEach, expect, test } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { useSlideScroll } from './useSlideScroll'

enableAutoUnmount(afterEach)

/** A window of 1000 px showing a slide of `height` px (the test DOM has no layout). */
function mountSlide(height: number) {
  const scroller = ref<HTMLElement | null>(null)
  const content = ref<HTMLElement | null>(null)
  let slide!: ReturnType<typeof useSlideScroll>
  const Host = defineComponent({
    setup() {
      slide = useSlideScroll(scroller, content)
      return () => h('main', [h('div')])
    },
  })
  const wrapper = mount(Host)
  const element = wrapper.element as HTMLElement
  Object.defineProperties(element, {
    clientHeight: { get: () => 1000 },
    scrollHeight: { get: () => height },
    scrollBy: {
      value: ({ top }: { top: number }) => {
        element.scrollTop = Math.min(Math.max(element.scrollTop + top, 0), height - 1000)
        element.dispatchEvent(new Event('scroll'))
      },
    },
  })
  const show = async () => {
    scroller.value = element
    content.value = element.firstElementChild as HTMLElement
    await wrapper.vm.$nextTick()
  }
  return { slide, element, show }
}

const key = (value: string) => new KeyboardEvent('keydown', { key: value })

test('a slide shown later that fits hides nothing and leaves its keys', async () => {
  const { slide, show } = mountSlide(1000)
  await show()

  expect(slide.edges.value).toEqual({ start: false, end: false })
  expect(slide.scrollable.value).toBe(false)
  expect(slide.onKey(key('ArrowDown'))).toBe(false)
})

test('a tall slide fades where it continues and takes Down until its end', async () => {
  const { slide, element, show } = mountSlide(1800)
  await show()
  expect(slide.fade.value).toEqual({ 'mask-t-from-90%': false, 'mask-b-from-85%': true })

  expect(slide.onKey(key('ArrowDown'))).toBe(true)
  expect(element.scrollTop).toBe(150)
  slide.pageDown()

  expect(element.scrollTop).toBe(800)
  expect(slide.fade.value).toEqual({ 'mask-t-from-90%': true, 'mask-b-from-85%': false })
  expect(slide.onKey(key('ArrowDown'))).toBe(false)
})

test('goes back to the top for the next slide', async () => {
  const { slide, element, show } = mountSlide(1800)
  await show()
  slide.pageDown()

  slide.toTop()

  expect(element.scrollTop).toBe(0)
  expect(slide.edges.value).toEqual({ start: false, end: true })
})

test('does nothing before a slide is shown', () => {
  const { slide } = mountSlide(1800)

  expect(slide.onKey(key('ArrowDown'))).toBe(false)
  expect(() => slide.toTop()).not.toThrow()
})
