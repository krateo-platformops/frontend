import dayjs from 'dayjs'

export type FilterType = {
  // Optional: when omitted (e.g. filters built from composed control widgets), the
  // match strategy is inferred from the value type. Table-style filters still pass it.
  fieldType?: 'string' | 'number' | 'boolean' | 'date' | 'daterange'
  fieldName: string[]
  fieldValue: unknown
}

export const inferFieldType = (value: unknown): NonNullable<FilterType['fieldType']> => {
  if (dayjs.isDayjs(value)) { return 'date' }
  if (Array.isArray(value) && dayjs.isDayjs(value[0])) { return 'daterange' }
  if (typeof value === 'boolean') { return 'boolean' }
  if (typeof value === 'number') { return 'number' }
  return 'string'
}

/** Text of a value, lower-cased, for the substring match: a number or a boolean compares as it is written. */
const lowered = (value: unknown): string => String(value).toLowerCase()

const matchesOne = (itemValue: unknown, fieldValue: unknown, fieldType: NonNullable<FilterType['fieldType']>): boolean => {
  if (itemValue === null || itemValue === undefined) {
    return false
  }

  switch (fieldType) {
    case 'string':
      if (Array.isArray(itemValue)) {
        return itemValue.some((val: unknown) => lowered(val).includes(lowered(fieldValue)))
      }
      return lowered(itemValue).includes(lowered(fieldValue))

    case 'number':
      return Number(itemValue) === Number(fieldValue)

    case 'boolean': {
      const normalizedFilterValue = typeof fieldValue === 'boolean' ? fieldValue : fieldValue === 'true'
      return Boolean(itemValue) === normalizedFilterValue
    }

    case 'date':
      if (typeof itemValue === 'string' && dayjs.isDayjs(fieldValue)) {
        return dayjs(itemValue).startOf('day').isSame(fieldValue.startOf('day'), 'day')
      }
      return true

    case 'daterange': {
      if (typeof itemValue === 'string' && Array.isArray(fieldValue) && dayjs.isDayjs(fieldValue[0]) && dayjs.isDayjs(fieldValue[1])) {
        const date = dayjs(itemValue).startOf('day')
        const fromValid = fieldValue[0] ? date.isSame(fieldValue[0].startOf('day')) || date.isAfter(fieldValue[0].startOf('day')) : true
        const toValid = fieldValue[1] ? date.isSame(fieldValue[1].startOf('day')) || date.isBefore(fieldValue[1].startOf('day')) : true
        return fromValid && toValid
      }
      return true
    }

    default:
      return itemValue === fieldValue
  }
}

/**
 * Whether a row's value passes one filter. A filter that holds several values (a Select with `mode: multiple`, a group of
 * Checkboxes) passes a row that matches ANY of them, and one whose list is empty passes every row: nothing is chosen. Such a
 * list was read as text (`toLowerCase` of an array), which threw and replaced the filtered Table with an error (#1532).
 * A date range is a pair, not a choice of values, and keeps its own rule.
 */
export const matchesFilter = (itemValue: unknown, filter: FilterType): boolean => {
  const { fieldValue } = filter
  const fieldType = filter.fieldType ?? inferFieldType(fieldValue)

  if (Array.isArray(fieldValue) && fieldType !== 'daterange') {
    return fieldValue.length === 0 || fieldValue.some((one) => matchesOne(itemValue, one, filter.fieldType ?? inferFieldType(one)))
  }

  return matchesOne(itemValue, fieldValue, fieldType)
}
