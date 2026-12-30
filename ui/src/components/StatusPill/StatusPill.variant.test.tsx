// @vitest-environment jsdom
/**
 * A coloured pill's `variant` (frontend#1536): the colour's inline style covered antd's variant, so the three looked alike.
 * `outlined` keeps the ink and the edge on no tint; `filled` and `solid` draw the soft tint.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import StatusPill from './StatusPill'

afterEach(cleanup)

const pill = (variant?: string) => render(<StatusPill color='green' label='Ready' variant={variant} />).container.querySelector('.ant-tag') as HTMLElement

describe('a coloured pill\'s variant', () => {
  it('outlined has no tint, and keeps its ink and edge', () => {
    const { style } = pill('outlined')

    expect(style.backgroundColor).toBe('transparent')
    expect(style.borderColor).not.toBe('')
    expect(style.color).not.toBe('')
  })

  it.each([undefined, 'filled', 'solid'])('%s draws the soft tint', (variant) => {
    expect(pill(variant).style.backgroundColor).toContain('color-mix')
  })
})
