// @vitest-environment jsdom
/** Not read yet is never shown as none: an empty state of the previous selection's answer says nothing. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { StaleAnswerProvider } from '../../context/StaleAnswerContext'

import { WidgetEmpty } from './WidgetStates'

afterEach(cleanup)

const draw = (stale: boolean) => render(
  <StaleAnswerProvider value={stale}>
    <WidgetEmpty description='No rows'><button type='button'>Start</button></WidgetEmpty>
  </StaleAnswerProvider>,
).container

describe('WidgetEmpty on the previous answer', () => {
  it('shows a loading placeholder: no words, no picture, no action', () => {
    const container = draw(true)

    expect(container.textContent).toBe('')
    expect(container.querySelector('.ant-empty')).toBeNull()
    expect(container.querySelector('.ant-skeleton')).not.toBeNull()
  })

  it('says it once the answer is the current one', () => {
    const container = draw(false)

    expect(container.textContent).toContain('No rows')
    expect(container.querySelector('.ant-skeleton')).toBeNull()
  })
})
