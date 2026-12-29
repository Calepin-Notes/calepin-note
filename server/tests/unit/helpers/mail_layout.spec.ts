import { test } from '@japa/runner'
import { brand, colors } from '@calepin/shared/brand'
import { escapeHtml, renderMailHtml, renderMailText, type MailContent } from '#helpers/mail_layout'

const content: MailContent = {
  locale: 'fr',
  heading: 'Bonjour <b>',
  paragraphs: ['Premier', 'Second'],
  action: { label: 'Ouvrir', url: 'https://calepin.test/x?token=1&a=2' },
  footer: 'Pied',
}

test.group('helpers / mail layout', () => {
  test('escapes html special characters', ({ assert }) => {
    assert.equal(
      escapeHtml(`<a href="x">'&'</a>`),
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;'
    )
  })

  test('renders branded html with escaped content', ({ assert }) => {
    const html = renderMailHtml(content)
    assert.include(html, brand.name)
    assert.include(html, colors['accent-strong'])
    assert.include(html, 'Bonjour &lt;b&gt;')
    assert.include(html, 'token=1&amp;a=2')
    assert.include(html, 'lang="fr"')
  })

  test('renders a text alternative containing the link', ({ assert }) => {
    const text = renderMailText(content)
    assert.include(text, 'https://calepin.test/x?token=1&a=2')
    assert.include(text, 'Second')
  })
})
