// @vitest-environment jsdom
/** `size: small` is the smaller line on any Paragraph; a Paragraph without it is drawn as before (a secondary one is small by its type). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import Paragraph from './Paragraph'
import type { ParagraphWidgetData } from './Paragraph'

afterEach(cleanup)

const draw = (widgetData: Partial<ParagraphWidgetData>) =>
  render(<Paragraph resourcesRefs={{ items: [] }} uid='p' widgetData={{ allowedResources: [], text: 'A sentence', ...widgetData } as ParagraphWidgetData} />).container.firstElementChild as HTMLElement

const sheet = readFileSync(join(__dirname, 'Paragraph.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('Paragraph size', () => {
  it('size small carries the small class, on a plain, a secondary and a warning line', () => {
    for (const type of [undefined, 'secondary', 'warning'] as const) {
      expect(draw({ size: 'small', type }).className).toMatch(/small/)
    }
  })

  it('without size no line carries the small class, whatever its type', () => {
    for (const type of [undefined, 'secondary', 'warning', 'danger'] as const) {
      expect(draw({ type }).className).not.toMatch(/small/)
    }
  })

  it('the small class sets the small size, and a secondary line keeps the small size its type gives it', () => {
    expect(sheet.match(/\.paragraph\.small\s*\{([^}]*)\}/)?.[1]).toMatch(/font-size:\s*var\(--krateo-text-body-sm\)/)
    expect(sheet.match(/\.paragraph:global\(\.ant-typography-secondary\)\s*\{([^}]*)\}/)?.[1]).toMatch(/font-size:\s*var\(--krateo-text-body-sm\)/)
  })
})
