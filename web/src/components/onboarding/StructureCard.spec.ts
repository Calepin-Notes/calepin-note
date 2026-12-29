import { expect, test } from 'vitest'
import { mount } from '@vue/test-utils'
import { Package } from 'lucide-vue-next'
import { fillStarterPack } from '@/helpers/starter_plan'
import { starterContent } from '@/onboarding/starter_content'
import { templateCatalog } from '@/templates_catalog/catalog'
import { testI18n } from '@/test/i18n'
import StructureCard from './StructureCard.vue'

const pack = fillStarterPack(
  starterContent.en.packs.product,
  { year: '2026', project: 'Blog' },
  templateCatalog.en
)

function mountCard(checked = false, slots: Record<string, string> = {}) {
  return mount(StructureCard, {
    props: { pack, title: 'Product development', description: 'Follow a product.', icon: Package, checked },
    slots,
    global: { plugins: [testI18n()] },
  })
}

test('shows a checkbox named by the title and described by the description', () => {
  const wrapper = mountCard()
  const checkbox = wrapper.get('input[type="checkbox"]')

  expect(wrapper.get('label').text()).toContain('Product development')
  expect(wrapper.get(`#${checkbox.attributes('aria-describedby')}`).text()).toBe('Follow a product.')
  expect((checkbox.element as HTMLInputElement).checked).toBe(false)
})

test('lists the notebooks, nested ones after their parent, the tags as chips and the templates', () => {
  const wrapper = mountCard()

  expect(wrapper.get('[data-testid="structure-notebooks"]').text()).toBe(
    'Product, Product › Features, Product › Bugs, Product › Decisions, Product › Release notes'
  )
  const chips = wrapper.get('[data-testid="structure-tags"]').findAll('span')
  expect(chips.map((chip) => chip.text())).toEqual(['#feature', '#bug', '#decision'])
  expect(chips[1]?.classes()).toContain('bg-rose')
  expect(wrapper.get('[data-testid="structure-templates"]').text()).toBe(
    'Bug report, Feature spec, Decision record (ADR)'
  )
})

test('reports a click on its checkbox through the model', async () => {
  const wrapper = mountCard()

  await wrapper.get('input[type="checkbox"]').setValue(true)

  expect(wrapper.emitted('update:checked')).toEqual([[true]])
})

test('shows its field only once checked', () => {
  const slots = { field: '<input id="extra" />' }

  expect(mountCard(false, slots).find('#extra').exists()).toBe(false)
  expect(mountCard(true, slots).find('#extra').exists()).toBe(true)
})

// Regression (issue #142): a third level read "Design › Mockups", without the top one.
test('names a notebook of the third level after all those above it', () => {
  const nested = {
    ...pack,
    notebooks: [
      {
        key: 'a',
        name: 'Blog',
        children: [{ key: 'b', name: 'Design', children: [{ key: 'c', name: 'Mockups' }] }],
      },
    ],
  }
  const wrapper = mount(StructureCard, {
    props: { pack: nested, title: 'x', description: 'y', icon: Package, checked: false },
    global: { plugins: [testI18n()] },
  })

  expect(wrapper.get('[data-testid="structure-notebooks"]').text()).toBe(
    'Blog, Blog › Design, Blog › Design › Mockups'
  )
})
