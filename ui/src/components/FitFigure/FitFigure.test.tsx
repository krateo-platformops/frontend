// @vitest-environment jsdom
/**
 * A figure in a tile never runs over the tile's border, at any width: its type size follows the room it has, down to a floor,
 * and what the floor still cannot fit is cut with an ellipsis while the whole figure stays reachable (the title, the accessible name).
 * jsdom lays nothing out, so the widths the browser would measure are given to the elements.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import FitFigure, { figureText, FIT_FLOOR, fitScale, withBreaks } from './FitFigure'

afterEach(cleanup)

describe('fitScale', () => {
  it('keeps the size while the figure fits, and shrinks it in proportion when it does not', () => {
    expect(fitScale({ available: 200, natural: 150 })).toBe(1)
    expect(fitScale({ available: 150, natural: 150 })).toBe(1)
    expect(fitScale({ available: 100, natural: 200 })).toBe(FIT_FLOOR)
    expect(fitScale({ available: 160, natural: 200 })).toBeCloseTo(0.8, 5)
  })

  it('never goes below the floor, however narrow the tile', () => {
    expect(fitScale({ available: 10, natural: 400 })).toBe(FIT_FLOOR)
  })

  it('measures nothing (no layout, a hidden tile): the size is left as it is', () => {
    expect(fitScale({ available: 0, natural: 0 })).toBe(1)
    expect(fitScale({ available: 0, natural: 200 })).toBe(1)
    expect(fitScale({ available: 120, natural: 0 })).toBe(1)
  })
})

/** What the browser would measure: the tile's room, the figure's natural width, and the width its own box shows (a cut figure shows less than it holds). */
let measured = { available: 0, natural: 0 }
const layout = (available: number, natural: number) => {
  measured = { available, natural }
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get() {
      const element = this as HTMLElement
      // The room is the width of what holds the statistic (not the statistic's own box, which is as wide as its content).
      if (element.querySelector(':scope > .ant-statistic') !== null) { return measured.available }
      if (element.dataset.figure !== undefined) { return Math.min(measured.natural * (Number.parseFloat(element.style.fontSize || '1') || 1), measured.available - 2) }
      return 0
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get() {
      const element = this as HTMLElement
      return element.dataset.figure === undefined ? 0 : measured.natural * (Number.parseFloat(element.style.fontSize || '1') || 1)
    },
  })
}

const tile = (text: string) => render(<div className='ant-statistic'><div className='ant-statistic-content'><span className='ant-statistic-content-value'><FitFigure text={text} /></span></div></div>)

describe('FitFigure', () => {
  it('shrinks the figure to the room the tile gives it; a figure that fits is plain: no title, no tab stop', () => {
    layout(146, 240)
    tile('123.456.789')
    const figure = screen.getByText('123.456.789')
    // 146 px of room less the 4 px of slack (so rounding never shaves the last pixel) is 142 for a figure of 240: a share of 142/240, not 0.6.
    // At 0.6 the figure would be 144 px in a 142 px box and cut; at 142/240 it fills the box exactly.
    expect(Number.parseFloat(figure.style.fontSize)).toBeCloseTo(142 / 240, 6)
    expect(figure.style.fontSize.endsWith('em')).toBe(true)
    expect(figure.getAttribute('title')).toBeNull()
    expect(figure.closest('[tabindex]')).toBeNull()
    cleanup()
    layout(300, 100)
    tile('42')
    expect(screen.getByText('42').style.fontSize).toBe('')
    expect(screen.getByText('42').closest('[tabindex]')).toBeNull()
  })

  it('a figure the floor still cannot fit keeps the floor, and the whole figure is reachable by keyboard and tap: a tab stop that opens a tooltip with it', async () => {
    layout(40, 400)
    tile('123.456.789.012')
    const figure = screen.getByText('123.456.789.012')
    expect(figure.style.fontSize).toBe(`${FIT_FLOOR}em`)
    expect(figure.style.maxWidth).toBe('36px')
    const stop = figure.closest<HTMLElement>('[tabindex]')
    expect(stop).not.toBeNull()
    expect(stop?.tabIndex).toBe(0)
    act(() => { stop?.focus() })
    expect((await screen.findByRole('tooltip')).textContent).toBe('123.456.789.012')
  })

  it('measures again when the web font arrives (document.fonts.ready), as the first measure was of the fallback font', async () => {
    let arrive: () => void = () => undefined
    Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: new Promise<void>((resolve) => { arrive = resolve }) } })
    layout(300, 100)
    tile('12.345')
    const figure = screen.getByText('12.345')
    expect(figure.style.fontSize).toBe('')
    layout(150, 300)
    await act(async () => {
      arrive()
      await Promise.resolve()
    })
    expect(figure.style.fontSize).toBe('0.5em')
    Reflect.deleteProperty(document, 'fonts')
  })

  it('an environment without document.fonts is measured once and does not fail', () => {
    Reflect.deleteProperty(document, 'fonts')
    layout(300, 100)
    expect(() => tile('12.345')).not.toThrow()
  })
})

describe('figureText: a percentage written with decimals', () => {
  it.each(['v1.36', '1.36.0', '10.0.0.1', '10.0.0.1:8080', '1.36-gke.1', 'http://10.1.2.3/v1.36'])('never changes %s, which is not a number', (value) => {
    expect([figureText(value, 'it'), figureText(value, 'en')]).toEqual([value, value])
  })
  it('takes the viewer\u2019s decimal mark', () => {
    expect([figureText('99.9271 %', 'it'), figureText('99.92%', 'it'), figureText('99.92 %', 'en')]).toEqual(['99,9271\u00a0%', '99,92%', '99.92\u00a0%'])
  })
})

describe('figureText: the fit applies to every value that cannot wrap, the number format only to real numbers', () => {
  it('writes a real number, and a string that is one as written, with the language\'s marks', () => {
    expect([figureText(12345678901, 'it'), figureText(1.69, 'it'), figureText('123456789', 'it'), figureText(1234.5, 'en')]).toEqual(['12.345.678.901', '1,69', '123.456.789', '1,234.5'])
  })

  it('takes a ready-made string without a space as it came, never reformatted', () => {
    expect([figureText('$12.345.678,90', 'it'), figureText('25,5k', 'it'), figureText('1.8.240', 'it'), figureText('0042', 'it')]).toEqual(['$12.345.678,90', '25,5k', '1.8.240', '0042'])
  })

  it('leaves a text with a space to wrap as today, and the missing or empty value to its own mark', () => {
    expect([figureText('4 of 4 healthy', 'it'), figureText('', 'it'), figureText(undefined, 'it'), figureText(null, 'it'), figureText(Number.NaN, 'it')]).toEqual([undefined, undefined, undefined, undefined, undefined])
  })
})

describe('a long figure breaks only after a thousands mark', () => {
  const breaks = (text: string) => render(<span>{withBreaks(text)}</span>).container

  it('puts a break opportunity after each mark that ends a group of thousands, and changes no character', () => {
    expect(breaks('123.456.789').querySelectorAll('wbr')).toHaveLength(2)
    expect(breaks('1,234,567,890').querySelectorAll('wbr')).toHaveLength(3)
    expect(breaks('123.456.789').textContent).toBe('123.456.789')
    expect(breaks('1.234.567').querySelector('span')?.innerHTML).toBe('1.<wbr>234.<wbr>567')
  })

  it('CONTROL: a figure with no group mark has none, and a decimal mark is not a group mark', () => {
    expect(breaks('47').querySelectorAll('wbr')).toHaveLength(0)
    expect(breaks('4,5').querySelectorAll('wbr')).toHaveLength(0)
    expect(breaks('12,34').querySelectorAll('wbr')).toHaveLength(0)
  })

  it('takes the floor it is given: the size of a heading, not half', () => {
    expect(fitScale({ available: 100, floor: 0.7, natural: 400 })).toBe(0.7)
    expect(fitScale({ available: 300, floor: 0.7, natural: 400 })).toBeCloseTo(0.75, 5)
  })
})
