// @vitest-environment jsdom
/**
 * YamlViewer shows the document as it is: no empty last line (js-yaml's `dump` ends with a newline), and line numbers only
 * where there is more than one line to number (a one-line value, a command, gains nothing from a "1").
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ThemeModeProvider } from '../../context/ThemeModeContext'

import YamlViewer from './YamlViewer'

afterEach(cleanup)

const draw = (json: unknown) => render(<ThemeModeProvider><YamlViewer resourcesRefs={{ items: [] }} uid='y' widget={{} as never} widgetData={{ json: JSON.stringify(json) }} /></ThemeModeProvider>)
const numbers = (container: HTMLElement) => container.querySelectorAll('.linenumber').length

describe('YamlViewer', () => {
  it('a single line has no line number and no empty line after it', () => {
    const { container } = draw({ kubectl: 'describe composition demo' })
    expect(numbers(container)).toBe(0)
    expect(container.querySelector('code')?.textContent).toBe('kubectl: describe composition demo')
  })

  it('two lines are numbered 1 and 2, and no third empty one', () => {
    const { container } = draw({ one: 1, two: 2 })
    expect(numbers(container)).toBe(2)
    expect(container.querySelector('code')?.textContent?.endsWith('\n')).toBe(false)
  })
})
