import { describe, expect, it } from 'vitest'

import { RAIL_MAX_WIDTH, RAIL_MIN_WIDTH, widthAfterKey } from './railWidth'

describe('widthAfterKey: the resize grip\'s keys', () => {
  it('Left widens and Right narrows by one step; Shift takes the large one', () => {
    expect([widthAfterKey(400, 'ArrowLeft', false, 0, 1440), widthAfterKey(400, 'ArrowRight', false, 0, 1440), widthAfterKey(400, 'ArrowLeft', true, 0, 1440), widthAfterKey(500, 'ArrowRight', true, 0, 1440)]).toEqual([424, 376, 496, 404])
  })
  it('stays inside the range, and Home and End are its ends', () => {
    expect([widthAfterKey(RAIL_MAX_WIDTH, 'ArrowLeft', true, 0, 1440), widthAfterKey(RAIL_MIN_WIDTH, 'ArrowRight', true, 0, 1440), widthAfterKey(500, 'Home', false, 0, 1440), widthAfterKey(500, 'End', false, 0, 1440)]).toEqual([RAIL_MAX_WIDTH, RAIL_MIN_WIDTH, RAIL_MIN_WIDTH, RAIL_MAX_WIDTH])
  })
  it('never takes more than the viewport leaves once the history split\'s extra is out (the same room as the drag)', () => {
    expect(widthAfterKey(600, 'End', false, 256, 900)).toBe(900 - 200 - 256)
  })
  it('any other key is not its key', () => {
    expect([widthAfterKey(400, 'a', false, 0, 1440), widthAfterKey(400, 'ArrowUp', false, 0, 1440), widthAfterKey(400, 'Tab', true, 0, 1440)]).toEqual([null, null, null])
  })
})
