// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { TableRow } from './tableSorting'
import { withCellLink } from './withCellLink'

const rowOf = (href?: string): TableRow => [
  { kind: 'jsonSchemaType', stringValue: 'snowplow', type: 'string', valueKey: 'name', ...(href ? { href } : {}) },
  { href: '/elsewhere', kind: 'jsonSchemaType', stringValue: 'Ready', type: 'string', valueKey: 'state' },
] as unknown as TableRow

const draw = (valueKey: string, row: TableRow, go = vi.fn()) => {
  const cell = withCellLink(valueKey, () => 'snowplow', go)
  render(<>{cell(undefined, row)}</>)

  return go
}

afterEach(cleanup)

describe('withCellLink', () => {
  it('a cell with an in-app href is a link, and a plain click goes through the router', () => {
    const go = draw('name', rowOf('/observability/component/snowplow'))

    fireEvent.click(screen.getByRole('link', { name: 'snowplow' }))

    expect(go).toHaveBeenCalledWith('/observability/component/snowplow')
  })

  it('a cell without an href, or one the row names for another column, is drawn as it was', () => {
    draw('name', rowOf())

    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('snowplow')).toBeDefined()
  })

  it('an href that is not a route or an http(s) URL is not a link, whatever it is', () => {
    // Built, not written out: a literal script address would trip the no-script-url rule, which is right everywhere else.
    const scriptUrl = ['java', 'script:alert(1)'].join('')
    draw('name', rowOf(scriptUrl))

    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('snowplow')).toBeDefined()
  })
})
