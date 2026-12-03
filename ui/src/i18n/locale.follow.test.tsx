// @vitest-environment jsdom
/**
 * antd's locale and dayjs's follow `setLocale`, through `useLocale`: the one value the catalog follows.
 * The ThemeModeProvider hands antd the pack of the locale in force, and `setLocale` moves dayjs, so a
 * Table's empty text, a DatePicker's placeholder and every date a widget formats change together, in
 * place, without a reload.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { DatePicker, Table } from 'antd'
import dayjs from 'dayjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(),
  addListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
  matches: false,
  media: query,
  onchange: null,
  removeEventListener: vi.fn(),
  removeListener: vi.fn(),
}))

import { ThemeModeProvider } from '../context/ThemeModeContext'

import { getLocale, setLocale, useLocale } from './locale'

const Probe = () => (
  <>
    <Table columns={[{ dataIndex: 'a', title: 'A' }]} dataSource={[]} />
    <DatePicker />
  </>
)

describe('antd and dayjs follow the locale', () => {
  beforeEach(async () => { await setLocale('en') })
  afterEach(async () => {
    cleanup()
    await setLocale('en')
  })

  it('English by default: antd\'s own text and dayjs are English', () => {
    render(<ThemeModeProvider><Probe /></ThemeModeProvider>)
    expect(screen.getAllByText('No data').length).toBeGreaterThan(0)
    expect(screen.getByPlaceholderText('Select date')).toBeTruthy()
    expect(dayjs('2026-11-30T14:05:00').format('MMM')).toBe('Nov')
  })

  it('switching to Italiano changes antd\'s text and dayjs in place, and back', async () => {
    render(<ThemeModeProvider><Probe /></ThemeModeProvider>)
    await act(async () => { await setLocale('it') })
    expect(getLocale()).toBe('it')
    expect(screen.getAllByText('Nessun dato').length).toBeGreaterThan(0)
    expect(screen.getByPlaceholderText('Selezionare la data')).toBeTruthy()
    expect(dayjs('2026-11-30T14:05:00').format('D MMM YYYY')).toBe('30 nov 2026')
    expect(document.documentElement.lang).toBe('it')

    await act(async () => { await setLocale('en') })
    expect(screen.getAllByText('No data').length).toBeGreaterThan(0)
    expect(dayjs('2026-11-30T14:05:00').format('MMM')).toBe('Nov')
    expect(document.documentElement.lang).toBe('en')
  })

  it('dayjs is already Italian when the subscribers re-render', async () => {
    const seen: string[] = []
    const Dates = () => {
      useLocale()
      seen.push(dayjs('2026-11-30').format('MMM'))
      return null
    }
    render(<ThemeModeProvider><Dates /></ThemeModeProvider>)
    seen.length = 0
    await act(async () => { await setLocale('it') })
    expect(seen.length).toBeGreaterThan(0)
    expect(new Set(seen)).toEqual(new Set(['nov']))
  })

  it('an unsupported locale is refused and nothing moves', async () => {
    await expect(setLocale('fr' as never)).rejects.toThrow(/unsupported/)
    expect(getLocale()).toBe('en')
    expect(dayjs('2026-11-30').format('MMM')).toBe('Nov')
  })
})
