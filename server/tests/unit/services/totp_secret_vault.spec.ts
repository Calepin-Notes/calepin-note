import { test } from '@japa/runner'
import TotpSecretVault from '#services/totp_secret_vault'

const secret = 'KRUGS4ZANFZSAYJAORSXG5BAONSWG4TF'

test.group('TotpSecretVault', () => {
  test('seals a secret into a value that does not show it, and opens it back', ({ assert }) => {
    const vault = new TotpSecretVault()

    const sealed = vault.seal('user-a', secret)

    assert.notInclude(sealed, secret)
    assert.equal(vault.open('user-a', sealed), secret)
  })

  test('seals the same secret differently each time', ({ assert }) => {
    const vault = new TotpSecretVault()

    assert.notEqual(vault.seal('user-a', secret), vault.seal('user-a', secret))
  })

  test('does not open the value of another account', ({ assert }) => {
    const vault = new TotpSecretVault()

    assert.isNull(vault.open('user-b', vault.seal('user-a', secret)))
  })

  test('does not open an altered, clear or empty value', ({ assert }) => {
    const vault = new TotpSecretVault()
    const sealed = vault.seal('user-a', secret)

    assert.isNull(vault.open('user-a', `${sealed.slice(0, -2)}xx`))
    assert.isNull(vault.open('user-a', secret))
    assert.isNull(vault.open('user-a', ''))
  })
})
