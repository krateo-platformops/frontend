// @vitest-environment jsdom
/** `ellipsis: true` keeps the text to one line (frontend#1536): the paragraph's `pre-line` used to win over antd's `nowrap`. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import Paragraph from './Paragraph'
import type { ParagraphWidgetData } from './Paragraph'

afterEach(cleanup)

const draw = (widgetData: Partial<ParagraphWidgetData>) =>
  render(<Paragraph resourcesRefs={{ items: [] }} uid='p' widgetData={{ allowedResources: [], text: 'A long sentence', ...widgetData } as ParagraphWidgetData} />).container.firstElementChild as HTMLElement

const sheet = readFileSync(join(__dirname, 'Paragraph.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

describe('Paragraph ellipsis', () => {
  it('a paragraph and a title with ellipsis carry the one-line class', () => {
    expect(draw({ ellipsis: true }).className).toMatch(/ellipsis/)
    expect(draw({ ellipsis: true, level: 3 }).className).toMatch(/ellipsis/)
  })

  it('without ellipsis the text wraps as before', () => {
    expect(draw({}).className).not.toMatch(/ellipsis/)
  })

  it('the one-line class out-specifies the paragraph\'s pre-line', () => {
    expect(sheet.match(/\.paragraph\s*\{([^}]*)\}/)?.[1]).toMatch(/white-space:\s*pre-line/)
    expect(sheet.match(/\.paragraph\.ellipsis\s*\{([^}]*)\}/)?.[1]).toMatch(/white-space:\s*nowrap/)
  })
})
