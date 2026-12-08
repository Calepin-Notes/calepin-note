import { test } from '@japa/runner'
import type { SyncMutation } from '@calepin/shared'
import { canonicalJson, mutationFingerprint } from '#helpers/sync_fingerprint'

const base: SyncMutation = {
  mutation_id: '0190a000-0000-7000-8000-000000000001',
  entity: 'notes',
  op: 'upsert',
  id: '0190a000-0000-7000-8000-000000000002',
  base_revision: 3,
  data: { title: 'Title', body: 'Body', pinned: false },
}

test.group('helpers / sync_fingerprint', () => {
  test('canonical JSON sorts object keys at every depth', ({ assert }) => {
    assert.equal(
      canonicalJson({ b: 1, a: { d: [2, { z: 1, y: 0 }], c: null } }),
      '{"a":{"c":null,"d":[2,{"y":0,"z":1}]},"b":1}'
    )
  })

  test('canonical JSON keeps array order and drops undefined members', ({ assert }) => {
    assert.equal(canonicalJson([3, 1, 2]), '[3,1,2]')
    assert.equal(canonicalJson({ a: undefined, b: 'x' }), '{"b":"x"}')
    assert.equal(canonicalJson('é\n'), '"é\\n"')
  })

  test('is a sha256 hex digest, stable across key order', ({ assert }) => {
    const reordered = { ...base, data: { pinned: false, body: 'Body', title: 'Title' } }

    assert.match(mutationFingerprint(base), /^[0-9a-f]{64}$/)
    assert.equal(mutationFingerprint(reordered), mutationFingerprint(base))
  })

  test('ignores the mutation id', ({ assert }) => {
    const replay = { ...base, mutation_id: '0190a000-0000-7000-8000-000000000009' }

    assert.equal(mutationFingerprint(replay), mutationFingerprint(base))
  })

  test('changes with the entity, id, op, base revision or data', ({ assert }) => {
    const variants: SyncMutation[] = [
      { ...base, entity: 'templates' },
      { ...base, id: '0190a000-0000-7000-8000-000000000003' },
      { ...base, op: 'delete' },
      { ...base, base_revision: 4 },
      { ...base, base_revision: null },
      { ...base, data: { ...base.data, body: 'Body!' } },
    ]

    const fingerprints = new Set(
      [base, ...variants].map((mutation) => mutationFingerprint(mutation))
    )

    assert.equal(fingerprints.size, variants.length + 1)
  })

  test('tells a null base revision from a zero one', ({ assert }) => {
    assert.notEqual(
      mutationFingerprint({ ...base, base_revision: null }),
      mutationFingerprint({ ...base, base_revision: 0 })
    )
  })
})
