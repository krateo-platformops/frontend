// @vitest-environment jsdom
/** `type` changes a Paragraph's colour only; the smaller size is its own field: `size: small`. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import Paragraph from './Paragraph'
import type { ParagraphWidgetData } from './Paragraph'

afterEach(cleanup)

const draw = (widgetData: Partial<ParagraphWidgetData>) =>
  render(<Paragraph resourcesRefs={{ items: [] }} uid='p' widgetData={{ allowedResources: [], text: 'A sentence', ...widgetData } as ParagraphWidgetData} />).container.firstElementChild as HTMLElement

describe('Paragraph size', () => {
  it('size small carries the small class', () => {
    expect(draw({ size: 'small' }).className).toMatch(/small/)
  })

  it.each([undefined, 'secondary', 'warning', 'danger'] as const)('type %s alone does not make it small', (type) => {
    expect(draw({ type }).className).not.toMatch(/small/)
  })

  it('a secondary small line is small, a secondary plain one is not', () => {
    expect(draw({ size: 'small', type: 'secondary' }).className).toMatch(/small/)
    expect(draw({ type: 'secondary' }).className).not.toMatch(/small/)
  })

  it('the stylesheet no longer sizes by type', () => {
    const sheet = readFileSync(join(__dirname, 'Paragraph.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const secondary = sheet.match(/\.paragraph:global\(\.ant-typography-secondary\)\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(secondary).not.toMatch(/font-size/)
  })
})
