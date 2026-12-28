// @vitest-environment jsdom
/**
 * The icon tile is ONE drawing: a List row's `iconVariant: tile` and the icon of a result page come through it. It has a soft tint of
 * the palette colour, the glyph in the colour, no border, the row's radius, and a larger size that is a multiple of the row's.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { getColorCode } from '../../theme/palette'

import { IconTile } from './IconTile'

const tile = (props: Partial<Parameters<typeof IconTile>[0]> = {}) => {
  const { getByTestId } = render(<IconTile color='info' icon={['fas', 'lock']} {...props} />)
  return getByTestId('icon-tile')
}

describe('IconTile', () => {
  afterEach(() => { cleanup() })

  it('is tinted from the palette colour, with the glyph in that colour', () => {
    const el = tile({ color: 'warning' })
    expect(el.style.color).not.toBe('')
    expect(el.style.backgroundColor).toContain('color-mix')
    expect(el.style.backgroundColor).toContain(getColorCode('warning'))
  })

  it('has no border of its own', () => {
    expect(tile().style.border).toBe('')
  })

  it('the large size is a class of the same tile, not another component', () => {
    const small = tile()
    cleanup()
    const large = tile({ size: 'large' })
    expect(large.className.split(' ').length).toBe(small.className.split(' ').length + 1)
  })

  it('takes a placement class from the caller and keeps its own', () => {
    expect(tile({ className: 'row-placement' }).className).toContain('row-placement')
  })
})
