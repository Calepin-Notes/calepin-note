import { test } from '@japa/runner'
import PageFetchSlots from '#services/page_fetch_slots'

test.group('PageFetchSlots', () => {
  test('grants slots up to its capacity, then refuses', ({ assert }) => {
    const slots = new PageFetchSlots(2)

    assert.deepEqual(
      [slots.tryAcquire(), slots.tryAcquire(), slots.tryAcquire()],
      [true, true, false]
    )
    assert.equal(slots.taken, 2)
  })

  test('a released slot can be taken again', ({ assert }) => {
    const slots = new PageFetchSlots(1)
    slots.tryAcquire()

    slots.release()

    assert.isTrue(slots.tryAcquire())
    assert.isFalse(slots.tryAcquire())
  })

  test('a refused acquisition takes nothing', ({ assert }) => {
    const slots = new PageFetchSlots(1)
    slots.tryAcquire()
    slots.tryAcquire()

    slots.release()

    assert.equal(slots.taken, 0)
  })

  test('releasing more than was taken never frees extra slots', ({ assert }) => {
    const slots = new PageFetchSlots(1)

    slots.release()

    assert.equal(slots.taken, 0)
    assert.isTrue(slots.tryAcquire())
    assert.isFalse(slots.tryAcquire())
  })

  test('holds four slots by default and none with a capacity of zero', ({ assert }) => {
    assert.equal(new PageFetchSlots().capacity, 4)
    assert.isFalse(new PageFetchSlots(0).tryAcquire())
  })
})
