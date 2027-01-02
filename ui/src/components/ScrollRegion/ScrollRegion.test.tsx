// @vitest-environment jsdom
/**
 * A code block that scrolls is reached and named by keyboard; one that fits adds no tab stop (WCAG 2.1.1).
 * jsdom lays nothing out, so the sizes are given; visual/scrollRegion.spec.ts does it in a real browser.
 */
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ThemeModeProvider } from '../../context/ThemeModeContext'
import YamlViewer from '../../widgets/YamlViewer/YamlViewer'
import CodeHighlighter from '../CodeHighlighter'
import { SafeMarkdown } from '../SafeMarkdown/SafeMarkdown'
import YamlBlock from '../YamlBlock'

import ScrollRegion from './ScrollRegion'

/** Every element's box and content, in px. */
const sizes = ({ box, content }: { box: number; content: number }) => {
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(box)
  vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(content)
}
const fits = { box: 300, content: 300 }
const overflows = { box: 300, content: 900 }

afterEach(() => { vi.restoreAllMocks() })

const blocks: [string, string, React.ReactElement][] = [
  ['the highlighter', 'values.yaml', <CodeHighlighter key='c' label='values.yaml' language='yaml'>{'a: 1'}</CodeHighlighter>],
  ['a YAML block', 'After', <YamlBlock key='b' label='After' value={{ a: 1 }} />],
  ['the YAML viewer', 'YAML document', <ThemeModeProvider key='v'><YamlViewer resourcesRefs={{ items: [] }} uid='y' widget={{} as never} widgetData={{ json: '{"a":1}' }} /></ThemeModeProvider>],
  ['code in a message', 'Code block', <SafeMarkdown key='m'>{'```\nkubectl get pods\n```'}</SafeMarkdown>],
]

describe('a block of text that may scroll', () => {
  it.each(blocks)('%s: scrolls, so it is a tab stop with a name', (_name, label, block) => {
    sizes(overflows)
    render(block)
    for (const region of screen.getAllByRole('region', { name: label })) {
      expect(region.tabIndex).toBe(0)
    }
  })

  it.each(blocks)('%s: fits, so it adds no tab stop and no landmark', (_name, _label, block) => {
    sizes(fits)
    const { container } = render(block)
    expect(container.querySelector('pre')).not.toBeNull()
    expect(screen.queryByRole('region')).toBeNull()
    expect(container.querySelector('[tabindex]')).toBeNull()
  })

  it('follows its content: a stop only while there is something to scroll', () => {
    sizes(fits)
    const { rerender } = render(<ScrollRegion as='pre' label='Log'>one line</ScrollRegion>)
    expect(screen.queryByRole('region')).toBeNull()
    sizes(overflows)
    rerender(<ScrollRegion as='pre' label='Log'>one much longer line</ScrollRegion>)
    expect(screen.getByRole('region', { name: 'Log' }).tagName).toBe('PRE')
    sizes(fits)
    rerender(<ScrollRegion as='pre' label='Log'>one line</ScrollRegion>)
    expect(screen.queryByRole('region')).toBeNull()
  })
})
