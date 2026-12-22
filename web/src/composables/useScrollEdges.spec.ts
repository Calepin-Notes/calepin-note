import { afterEach, expect, test } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { useScrollEdges } from './useScrollEdges'

enableAutoUnmount(afterEach)

/** A scroller 300 px wide holding 500 px (the test DOM has no layout). */
function mountScroller() {
  let left = 0
  const Host = defineComponent({
    setup() {
      const scroller = ref<HTMLElement | null>(null)
      const { fade } = useScrollEdges(scroller)
      const setRef = (element: unknown) => {
        if (!(element instanceof HTMLElement) || scroller.value) return
        Object.defineProperties(element, {
          scrollLeft: { get: () => left },
          clientWidth: { get: () => 300 },
          scrollWidth: { get: () => 500 },
        })
        scroller.value = element
      }
      return () => h('div', { ref: setRef, class: fade.value })
    },
  })
  const wrapper = mount(Host)
  return {
    wrapper,
    async scrollTo(next: number) {
      left = next
      await wrapper.trigger('scroll')
    },
  }
}

test('fades the end at first, then the start once scrolled to the end', async () => {
  const { wrapper, scrollTo } = mountScroller()
  await wrapper.vm.$nextTick()
  expect(wrapper.classes()).toEqual(['mask-r-from-90%'])

  await scrollTo(200)

  expect(wrapper.classes()).toEqual(['mask-l-from-90%'])
})
