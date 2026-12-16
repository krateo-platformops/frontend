// TEMPORARY: fails on purpose to show that `test-result` turns red when one shard fails. Removed in the next commit.
import { expect, it } from 'vitest'

it('fails on purpose (shard proof)', () => {
  expect(1).toBe(2)
})
