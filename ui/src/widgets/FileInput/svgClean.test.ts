// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

import { cleanSvg } from './svgClean'

const wrap = (inner: string, attrs = 'viewBox="0 0 24 12"') => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${attrs}>${inner}</svg>`

describe('cleanSvg: what is refused, with the reason', () => {
  it.each([
    ['a script element', wrap('<script>alert(1)</script>'), { ok: false, reason: 'script' }],
    ['an event attribute', wrap('<rect width="4" height="4" onclick="alert(1)"/>'), { attr: 'onclick', ok: false, reason: 'event' }],
    ['a javascript: address', wrap('<a href="javascript:alert(1)"><rect width="4" height="4"/></a>'), { ok: false, reason: 'script' }],
    ['a picture from another address', wrap('<image href="https://example.com/a.png"/>'), { ok: false, reason: 'external' }],
    ['an xlink picture from another address', wrap('<image xlink:href="//example.com/a.png"/>'), { ok: false, reason: 'external' }],
    ['a style that imports', wrap('<style>@import url(https://example.com/x.css);</style>'), { ok: false, reason: 'external' }],
    ['a fill that points elsewhere', wrap('<rect width="4" height="4" style="fill:url(https://example.com/p)"/>'), { ok: false, reason: 'external' }],
    ['embedded HTML', wrap('<foreignObject><div xmlns="http://www.w3.org/1999/xhtml">hi</div></foreignObject>'), { ok: false, reason: 'html' }],
    ['a DOCTYPE', `<!DOCTYPE svg [<!ENTITY x "y">]>${wrap('<rect/>')}`, { ok: false, reason: 'doctype' }],
    ['something that is not an SVG', '<html><body>hi</body></html>', { ok: false, reason: 'not-svg' }],
    ['text that is not XML', 'not xml at all <', { ok: false, reason: 'not-svg' }],
  ])('%s', (_name, source, expected) => {
    expect(cleanSvg(source)).toEqual(expected)
  })
})

describe('cleanSvg: what is kept', () => {
  it('keeps a plain drawing and reads its size from the viewBox, or from width and height', () => {
    const plain = cleanSvg(wrap('<rect width="4" height="4" fill="#fff"/>'))
    expect(plain).toMatchObject({ height: 12, ok: true, width: 24 })
    expect(cleanSvg(wrap('<rect/>', 'width="40" height="20"'))).toMatchObject({ height: 20, ok: true, width: 40 })
  })

  it('keeps references inside the drawing and small embedded pictures', () => {
    const verdict = cleanSvg(wrap('<defs><linearGradient id="g"><stop offset="0"/></linearGradient></defs><rect fill="url(#g)" width="4" height="4"/><use href="#g"/><image href="data:image/png;base64,iVBORw0KGgo="/>'))
    expect(verdict.ok).toBe(true)
  })

  it('drops comments, metadata and another tool\'s namespace without a word', () => {
    const verdict = cleanSvg(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 2 2"><!-- made with a tool --><metadata>x</metadata><g inkscape:label="layer"><rect width="2" height="2"/></g></svg>`)
    expect(verdict.ok).toBe(true)
    if (verdict.ok) {
      expect(verdict.svg).not.toMatch(/inkscape|metadata|made with/)
      expect(verdict.svg).toContain('<rect')
    }
  })
})
