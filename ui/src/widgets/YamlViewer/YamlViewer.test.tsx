// @vitest-environment jsdom
/**
 * YamlViewer shows the document as it is: no empty last line (js-yaml's `dump` ends with a newline), and line numbers only
 * where there is more than one line to number (a one-line value, a command, gains nothing from a "1").
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { StaleAnswerProvider } from '../../context/StaleAnswerContext'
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

describe('YamlViewer with no document', () => {
  const empty = (stale: boolean) => render(
    <StaleAnswerProvider value={stale}>
      <ThemeModeProvider><YamlViewer resourcesRefs={{ items: [] }} uid='y' widget={{} as never} widgetData={{ json: '' }} /></ThemeModeProvider>
    </StaleAnswerProvider>,
  ).container

  it('says nothing while it shows the previous answer: a loading placeholder, no words, no picture', () => {
    const container = empty(true)

    expect(container.textContent).toBe('')
    expect(container.querySelector('.ant-empty')).toBeNull()
    expect(container.querySelector('.ant-skeleton')).not.toBeNull()
  })

  it('says it once the answer is the current one', () => {
    const container = empty(false)

    expect(container.querySelector('.ant-empty')).not.toBeNull()
    expect(container.querySelector('.ant-skeleton')).toBeNull()
  })
})
