/**
 * THE HEADER ACTION MUST NOT PRINT OVER THE CARD'S CONTENT.
 *
 * #86 §0.9b pinned the `extraRefId` action against `.panel` so it centred against the FULL panel
 * height. That suited the alert-detail card — three short rows of body — and the rule shipped with
 * a note saying "single-consumer today".
 *
 * It gained a second consumer and broke. Centring against the panel means the taller the body, the
 * further the action travels into it. On the portal-builder card (a four-step Steps, ~200px of
 * body) the "Ask Agentiko" button landed on top of step four and overprinted it, legibly:
 * "Publishing commits every file — the page ro̶o̶t̶, e̶a̶c̶h̶". Caught in a recording of the live
 * page, and invisible to every test and lint in either repo.
 *
 * A SOURCE ASSERTION, because the defect is geometry produced by a stylesheet, and jsdom computes
 * no layout — a mounted Card reports zero for every box. This is a tripwire: it asserts the
 * containing block is the HEAD, which is the one region that cannot contain body text.
 */
import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

const css = (): string => readFileSync(new URL('./Card.module.css', import.meta.url), 'utf-8')

/** The `.ant-card-extra` rule of the header (the only one that is not nested in a media query). */
const extraRule = (): string => {
  const source = css()
  const start = source.indexOf('.panel :global(.ant-card-extra) {')
  expect(start, 'the .ant-card-extra rule is gone — re-point this tripwire').toBeGreaterThan(-1)
  return source.slice(start, source.indexOf('}', start))
}

describe('the card header extra', () => {
  it('stays in the head\'s flow: nothing is pinned out of it, so it cannot print over the title or the body', () => {
    // Pinned against the head it once centred the button on the title line but printed over the title in a narrow card
    // ("ZENDESK REQUESTS FOR THIS INCIDENT" cut behind "Raise a Zendesk request") and, pinned against the panel, over the body.
    expect(css()).not.toMatch(/hasExtraAction/)
    expect(extraRule()).not.toMatch(/position:\s*absolute/)
  })

  it('puts a text and a button on one centred line, a gap apart, wrapping only when the card cannot hold both', () => {
    const rule = extraRule()
    for (const declaration of ['display: flex', 'align-items: center', 'flex-wrap: wrap', 'gap:']) {
      expect(rule, declaration).toContain(declaration)
    }
  })
})

describe('a header whose title and extra do not both fit', () => {
  it('wraps the extra under the title, and the title takes the width its text needs (no flex-basis 0)', () => {
    const source = css()
    expect(source).toMatch(/\n\.panel :global\(\.ant-card-head-title\)\s*\{[^}]*flex:\s*0 1 auto/s)
    expect(source).toMatch(/\n\.panel :global\(\.ant-card-head-wrapper\)\s*\{[^}]*flex-wrap:\s*wrap/s)
  })
})
