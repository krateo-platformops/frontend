// @vitest-environment jsdom
/** The Progress readout is written with the viewer's decimal mark: 99.5 reads "99.5%" in English and "99,5%" in Italian. */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { setLocale } from '../../i18n'

import Progress from './Progress'
import type { ProgressWidgetData } from './Progress'

afterEach(async () => {
  cleanup()
  await setLocale('en')
})

const readout = (widgetData: Partial<ProgressWidgetData>) =>
  render(<Progress resourcesRefs={{ items: [] }} uid='p' widgetData={{ allowedResources: [], ...widgetData } as ProgressWidgetData} />).container.querySelector('.ant-progress-indicator')?.textContent

describe('Progress readout in the page language', () => {
  it.each([['en', '99.5%'], ['it', '99,5%']] as const)('%s: 99.5 reads %s', async (locale, text) => {
    await setLocale(locale)
    expect(readout({ percent: 99.5 })).toBe(text)
  })

  it.each([['en', '99.9845%'], ['it', '99,9845%']] as const)('%s: every decimal is kept: %s', async (locale, text) => {
    await setLocale(locale)
    expect(readout({ percent: 99.9845 })).toBe(text)
  })

  it('a whole percent reads as before', async () => {
    await setLocale('it')
    expect(readout({ percent: 70 })).toBe('70%')
  })

  it('a circle reads the same', async () => {
    await setLocale('it')
    expect(readout({ percent: 12.5, type: 'circle' })).toBe('12,5%')
  })

  it('a finished bar keeps antd\'s check, and a failed one its cross, with no text', () => {
    const icon = (widgetData: Partial<ProgressWidgetData>) => render(<Progress resourcesRefs={{ items: [] }} uid='p' widgetData={{ allowedResources: [], ...widgetData } as ProgressWidgetData} />).container
    expect(icon({ percent: 100, type: 'circle' }).querySelector('.ant-progress-indicator')?.textContent).toBe('')
    expect(icon({ percent: 100, type: 'circle' }).querySelector('.anticon-check')).not.toBeNull()
    expect(icon({ percent: 40, status: 'exception' }).querySelector('[class*="anticon-close"]')).not.toBeNull()
  })
})
