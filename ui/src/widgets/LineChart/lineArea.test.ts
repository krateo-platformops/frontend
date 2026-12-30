/**
 * #1540: with `area: true` every area was filled with the first palette colour, whatever the colour of its line, and the
 * gradient ran sideways. Each area now takes the colour its series is drawn in, fading towards the bottom.
 */
import { describe, expect, it } from 'vitest'

import { areaGradient, seriesAreaFill, seriesColourOf } from './lineArea'

const PALETTE = ['#2563eb', '#16a34a', '#dc2626']
const ROWS = [
  { day: 'Mon', team: 'payments' },
  { day: 'Tue', team: 'payments' },
  { day: 'Mon', team: 'search' },
  { day: 'Mon', team: 'login' },
]
const series = ROWS.map((row) => row.team)

describe('seriesAreaFill — each area in its own line\'s colour (#1540)', () => {
  it('a series takes the palette colour of its place in the data, as G2 colours its line', () => {
    const { style } = seriesAreaFill({ colorField: 'team', fallback: PALETTE[0], scale: { range: PALETTE }, series })
    expect(['payments', 'search', 'login'].map((team) => style.fill(ROWS.filter((row) => row.team === team)))).toEqual(PALETTE.map(areaGradient))
  })

  it('with a domain (colorMap, or the CR\'s scale.color) the colour is the domain\'s', () => {
    const colourOf = seriesColourOf({ domain: ['login', 'payments', 'search'], range: PALETTE }, series)
    expect(colourOf('login')).toBe(PALETTE[0])
    expect(colourOf('search')).toBe(PALETTE[2])
  })

  it('one series (no colorField) keeps the first colour', () => {
    const { style } = seriesAreaFill({ colorField: undefined, fallback: PALETTE[0], scale: { range: PALETTE }, series: [] })
    expect(style.fill([{ day: 'Mon' }])).toBe(areaGradient(PALETTE[0]))
  })

  it('fades from top to bottom: 90deg is top to bottom in G, where 180deg ran sideways', () => {
    expect(areaGradient('#2563eb')).toBe('linear-gradient(90deg, rgba(37,99,235,0.3) 0%, rgba(37,99,235,0) 100%)')
    expect(areaGradient('#abc')).toBe('linear-gradient(90deg, rgba(170,187,204,0.3) 0%, rgba(170,187,204,0) 100%)')
    expect(areaGradient('teal')).toBe('linear-gradient(90deg, teal 0%, transparent 100%)')
  })
})
