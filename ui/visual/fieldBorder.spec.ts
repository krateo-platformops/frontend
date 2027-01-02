/**
 * THE FRAME OF A FIELD AT REST, in a real browser (WCAG 1.4.11): an Input, an InputNumber, a Select, a DatePicker and a RangePicker wear the control-edge
 * colour, at 3:1 or better on the ground round them. The theme says so (tokens.controls.contrast.test.ts); this checks antd paints it.
 */
import { expect, type Locator, test } from '@playwright/test'

import { contrast } from './focusHarness'

const FIELDS = {
  DatePicker: ['example=DatePicker&doc=0', '.ant-picker'],
  // An input that can be cleared is a box with a borderless input in it: the frame is the box's.
  Input: ['example=Input&doc=0', '.ant-input-affix-wrapper'],
  InputNumber: ['example=InputNumber&doc=0', '.ant-input-number'],
  RangePicker: ['fixture=filter-fields', '[data-testid=range] .ant-picker'],
  Select: ['example=Select&doc=0', '.ant-select'],
  'a search box': ['fixture=filter-fields', '[data-testid=search] .ant-input'],
  'the button of a search box': ['fixture=filter-fields', '[data-testid=search] .ant-input-search-btn'],
} as const

/** The colour of the frame, the control-edge token as the browser resolves it, and the ground inside the frame. */
const look = (field: Locator) => field.evaluate((element) => {
  const probe = document.createElement('span')
  probe.style.color = 'var(--krateo-color-border-control)'
  document.body.append(probe)
  const edge = getComputedStyle(probe).color
  probe.remove()
  const { backgroundColor, borderTopColor, borderTopWidth } = getComputedStyle(element)
  return { edge, frame: borderTopColor, ground: backgroundColor, width: borderTopWidth }
})

for (const mode of ['light', 'dark'] as const) {
  for (const [name, [query, selector]] of Object.entries(FIELDS)) {
    test(`${name}: the frame is the control edge, 3:1 on its ground · ${mode}`, async ({ page }) => {
      await page.goto(`/visual/index.html?${query}&mode=${mode}`)
      const field = page.locator(selector).first()
      await field.waitFor()
      const { edge, frame, ground, width } = await look(field)
      expect(width, 'the element measured is the one with the frame').toBe('1px')
      expect(frame).toBe(edge)
      expect(contrast(frame, ground), `${frame} on ${ground}`).toBeGreaterThanOrEqual(3)
    })
  }
}
