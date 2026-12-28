// @vitest-environment jsdom
/**
 * BuilderGuide and PublishedAlert are drawn by BuilderHost, not by WidgetRenderer, so nothing above them subscribes to a language change.
 * A person who switches the language while a builder is open must see both in the new language, in place, without a reload.
 */
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import en from '../../i18n/en.json'
import it_ from '../../i18n/it.json'
import { setLocale } from '../../i18n/locale'
import type { BuilderGuideSpec } from '../builderSpec'

import { BuilderGuide } from './BuilderGuide'
import PublishedAlert, { type PublishedAnswer } from './PublishedAlert'

const ENGLISH = en as Record<string, string>
const ITALIAN = it_ as Record<string, string>

beforeAll(() => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
  }))
})
beforeEach(() => { window.localStorage.clear() })
afterEach(async () => {
  cleanup()
  await setLocale('en')
})

const guide: BuilderGuideSpec = { steps: [{ description: 'Name the page.', title: 'Start a draft' }], title: 'How a page gets built' }
const landed: PublishedAnswer = { deepLink: 'https://git.example.com/acme/demo/compare/main...builder/demo', denial: null }

describe('the builder host follows a language change on an open page', () => {
  it('BuilderGuide: the hide link and the rule line change in place', async () => {
    render(<BuilderGuide builderName='portal-builder' guide={guide} />)
    for (const key of ['app.builder.host.guide-hide', 'app.builder.host.guide-rule']) { expect(screen.getByText(ENGLISH[key]), `English ${key} before`).toBeTruthy() }
    await act(async () => { await setLocale('it') })
    for (const key of ['app.builder.host.guide-hide', 'app.builder.host.guide-rule']) {
      expect(screen.queryByText(ENGLISH[key]), `English ${key} left after the switch`).toBeNull()
      expect(screen.getByText(ITALIAN[key]), `Italian ${key} after the switch`).toBeTruthy()
    }
  })

  it('PublishedAlert: the title and the link to the change request change in place', async () => {
    render(<MemoryRouter><PublishedAlert draftKind='blueprint' onClose={() => undefined} published={landed} /></MemoryRouter>)
    for (const key of ['app.builder.host.published', 'app.builder.host.open-change-request']) { expect(screen.getByText(ENGLISH[key]), `English ${key} before`).toBeTruthy() }
    await act(async () => { await setLocale('it') })
    for (const key of ['app.builder.host.published', 'app.builder.host.open-change-request']) {
      expect(screen.queryByText(ENGLISH[key]), `English ${key} left after the switch`).toBeNull()
      expect(screen.getByText(ITALIAN[key]), `Italian ${key} after the switch`).toBeTruthy()
    }
  })
})
