import { test } from '@japa/runner'
import { brand } from '@calepin/shared/brand'
import { mailSender } from '#helpers/mail_sender'

test.group('mail sender', () => {
  test('uses the brand sender when nothing is configured', ({ assert }) => {
    assert.deepEqual(mailSender(undefined, undefined), {
      address: brand.mailFrom.address,
      name: brand.mailFrom.name,
    })
    assert.deepEqual(mailSender('  ', ''), {
      address: brand.mailFrom.address,
      name: brand.mailFrom.name,
    })
  })

  test("uses the operator's address and name, trimmed", ({ assert }) => {
    assert.deepEqual(mailSender(' notes@example.test ', ' My notes '), {
      address: 'notes@example.test',
      name: 'My notes',
    })
  })

  test('keeps the brand name when only the address is configured', ({ assert }) => {
    assert.deepEqual(mailSender('notes@example.test', undefined), {
      address: 'notes@example.test',
      name: brand.mailFrom.name,
    })
  })
})
