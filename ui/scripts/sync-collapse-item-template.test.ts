import { expect, it } from 'vitest'

import { collapseCopyIsCurrent } from './sync-collapse-item-template'

it('Collapse.schema.json itemTemplate is Listy.schema.json itemTemplate (npx tsx scripts/sync-collapse-item-template.ts)', () => {
  expect(collapseCopyIsCurrent()).toBe(true)
})
