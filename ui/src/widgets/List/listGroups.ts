/**
 * The groups of a List's `groupBy`, as data: one group per value of the item field, in the order the
 * schema says (Listy.schema.json `groupBy`), each with the items that carry that value in the order the
 * data gave them. A pure function, tested without rendering (listGroups.test.ts).
 */
export interface ListGroupSpec {
  field: string
  labelField?: string
  order?: string[]
}

export interface ListGroup {
  items: unknown[]
  /** the heading's words: the first item's `labelField`, else the value; undefined for the group of items with no value */
  label: string | undefined
  /** the value the items share; undefined for the group of items with no value */
  value: string | undefined
}

const fieldOf = (item: unknown, key: string): unknown =>
  (item && typeof item === 'object' ? (item as Record<string, unknown>)[key] : undefined)

/** The value an item is grouped by, as text; undefined when it has none (absent, null, empty, or an object). */
const groupValue = (item: unknown, field: string): string | undefined => {
  const value = fieldOf(item, field)
  if (typeof value === 'string') { return value === '' ? undefined : value }
  if (typeof value === 'number' || typeof value === 'boolean') { return String(value) }
  return undefined
}

export const listGroups = (items: readonly unknown[], spec: ListGroupSpec): ListGroup[] => {
  const byValue = new Map<string, unknown[]>()
  const other: unknown[] = []
  for (const item of items) {
    const value = groupValue(item, spec.field)
    if (value === undefined) {
      other.push(item)
    } else {
      const group = byValue.get(value) ?? []
      group.push(item)
      byValue.set(value, group)
    }
  }
  const listed = (spec.order ?? []).filter((value, index, order) => byValue.has(value) && order.indexOf(value) === index)
  const rest = [...byValue.keys()].filter((value) => !listed.includes(value))
  const groups: ListGroup[] = [...listed, ...rest].map((value) => {
    const members = byValue.get(value) ?? []
    const words = spec.labelField ? fieldOf(members[0], spec.labelField) : undefined
    return { items: members, label: typeof words === 'string' && words !== '' ? words : value, value }
  })
  return other.length ? [...groups, { items: other, label: undefined, value: undefined }] : groups
}
