// @vitest-environment jsdom
/**
 * `rowVariant: statistic`, a root page's stats strip as ONE Listy fed by one dataSource: an antd
 * Card per item holding an antd Statistic (title, value) and a secondary caption.
 *
 * COLOUR IS EXCEPTION-ONLY. A strip where every tile is coloured says nothing; the template tints a
 * tile only when its number is bad, and the healthy majority keeps the neutral ink. So the colour is
 * applied only when `itemTemplate.color` RESOLVES, never as the `gray` fallback the other variants
 * draw.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { library } from '@fortawesome/fontawesome-svg-core'
import { faCheck, faXmark } from '@fortawesome/free-solid-svg-icons'
import { cleanup, render, screen, within } from '@testing-library/react'
import { App } from 'antd'
import type * as ReactRouter from 'react-router'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'
import { getColorCode } from '../../theme/palette'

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

const navigate = vi.fn()
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  useNavigate: () => navigate,
}))
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }),
}))

import type { ItemTemplate } from './itemTemplate'
import { ListView } from './ListView'
import styles from './ListView.module.css'

library.add(faCheck, faXmark)

const strip = [
  { caption: 'from 9 alerts', label: 'Open incidents', tone: 'bad', value: 47 },
  { caption: 'oldest 3 days', label: 'Opened in the last 7 days', value: 12 },
  { label: 'Waiting for a decision', value: '' },
]

const template: ItemTemplate = {
  color: { map: { bad: 'red' }, value: '{tone}' },
  primaryText: '{label}',
  rowVariant: 'statistic',
  secondaryText: '{value}',
  subPrimaryText: '{caption}',
}

const renderStrip = (itemTemplate: ItemTemplate = template, items: unknown[] = strip) => render(
  <MemoryRouter>
    <App>
      <ListView itemTemplate={itemTemplate} items={items} rowKey='strip' />
    </App>
  </MemoryRouter>,
)

const tile = (title: string) => screen.getByText(title).closest('.ant-card') as HTMLElement
const value = (title: string) => tile(title).querySelector<HTMLElement>('.ant-statistic-content')!

describe('Listy rowVariant: statistic, with an icon and no frames', () => {
  afterEach(() => { cleanup() })
  const states = [{ icon: 'fa-check', label: 'OK', tone: 'bad', value: 92 }, { icon: 'fa-xmark', label: 'Critical', value: 0 }]
  const withIcon: ItemTemplate = { color: { map: { bad: 'red' }, value: '{tone}' }, icon: '{icon}', primaryText: '{label}', rowVariant: 'statistic', secondaryText: '{value}' }

  it('the icon stands by the title, hidden from a reader, in the tile’s colour when it has one', () => {
    renderStrip(withIcon, states)
    const icons = [...document.querySelectorAll('.ant-statistic-title svg')] as SVGElement[]
    expect(icons.map((icon) => icon.getAttribute('aria-hidden'))).toEqual(['true', 'true'])
    expect(icons[0].style.color).not.toBe('')
    expect(icons[1].style.color).toBe('')
    expect(screen.getByText('OK').textContent).toBe('OK')
  })

  it('borderless draws no frame and no tinted edge; outlined, the default, is as before', () => {
    renderStrip({ ...withIcon, tileVariant: 'borderless' }, states)
    expect(document.querySelectorAll('.ant-card-borderless, .ant-card:not(.ant-card-bordered)').length).toBeGreaterThan(0)
    expect(tile('OK').style.borderColor).toBe('')
    cleanup()
    renderStrip(withIcon, states)
    expect(tile('OK').style.borderColor).not.toBe('')
  })
})

describe('Listy rowVariant: statistic', () => {
  afterEach(() => {
    cleanup()
    navigate.mockReset()
  })

  it('draws one antd Card + Statistic per item: title, value and caption', () => {
    renderStrip()
    expect(document.querySelectorAll('.ant-card .ant-statistic')).toHaveLength(3)
    expect(within(tile('Open incidents')).getByText('47')).toBeTruthy()
    expect(within(tile('Open incidents')).getByText('from 9 alerts')).toBeTruthy()
  })

  it('writes a figure with the viewer\'s own group mark: 1.495 in Italian, never "1,495" (one and a half)', async () => {
    await setLocale('it')
    renderStrip(template, [{ label: 'Errors', value: '1495' }])
    expect(within(tile('Errors')).getByText('1.495')).toBeTruthy()
    cleanup()
    await setLocale('en')
    renderStrip(template, [{ label: 'Errors', value: '1495' }])
    expect(within(tile('Errors')).getByText('1,495')).toBeTruthy()
  })

  it('tints a tile only when its colour resolves; the others stay neutral', () => {
    renderStrip()
    expect(value('Open incidents').style.color).not.toBe('')
    expect(value('Opened in the last 7 days').style.color).toBe('')
    expect(tile('Opened in the last 7 days').style.borderColor).toBe('')
  })

  it('the tint is the palette colour the template named', () => {
    renderStrip()
    const probe = document.createElement('span')
    probe.style.color = getColorCode('red')
    expect(value('Open incidents').style.color).toBe(probe.style.color)
  })

  // `highlight` is the RESTAction's verdict. The tile must not work one out from its number or colour.
  describe('highlight', () => {
    const marked = [
      { color: 'red', label: 'Coloured, not highlighted', mark: false, value: '7' },
      { color: 'red', label: 'Highlighted zero', mark: true, value: '0' },
      { color: '', label: 'Highlighted, no colour', mark: true, value: '3' },
      { color: 'red', label: 'Not said', value: '9' },
    ]
    const byData: ItemTemplate = { color: { value: '{color}' }, highlight: '{mark}', primaryText: '{label}', rowVariant: 'statistic', secondaryText: '{value}' }
    const border = (label: string) => tile(label).style.borderColor

    it('draws the border exactly where it is true, whatever the value and the colour', () => {
      renderStrip(byData, marked)
      expect(marked.map(({ label }) => border(label) !== '')).toEqual([false, true, true, false])
      expect(value('Coloured, not highlighted').style.color).not.toBe('')
    })

    it('in the tile\'s colour, or the text colour when it has none', () => {
      renderStrip(byData, marked)
      expect(border('Highlighted zero')).toContain(getColorCode('red'))
      expect(border('Highlighted, no colour')).toContain('var(--text-color)')
    })

    it('a borderless tile has none', () => {
      renderStrip({ ...byData, tileVariant: 'borderless' }, marked)
      expect(marked.map(({ label }) => border(label))).toEqual(['', '', '', ''])
    })

    it('absent from the template: the border follows the colour, as before', () => {
      renderStrip({ ...byData, highlight: undefined }, marked)
      expect(marked.map(({ label }) => border(label) !== '')).toEqual([true, true, false, true])
    })
  })

  it('no `color` at all: every tile neutral (not the gray fallback)', () => {
    renderStrip({ ...template, color: undefined })
    for (const { label } of strip) {
      expect(value(label).style.color).toBe('')
    }
  })

  it('a value that resolves empty is a muted em-dash, never a blank read as zero', () => {
    renderStrip()
    expect(value('Waiting for a decision').textContent).toBe('—')
  })

  it('without `grid`, the tiles lay out as a reflowing strip', () => {
    const { container } = renderStrip()
    expect(container.querySelector('.ant-list')?.classList.contains(styles.statList)).toBe(true)
  })

  it('with `navigateTo`, a tile\'s title is a keyboard-reachable link', () => {
    renderStrip({ ...template, navigateTo: '/incidents?status=Open' })
    const card = tile('Open incidents')
    // The tile is not a control around its title: the title is the link (axe nested-interactive, aria-allowed-role).
    expect(card.getAttribute('role')).toBeNull()
    const link = screen.getByRole('link', { name: 'Open incidents' })
    expect(card.contains(link)).toBe(true)
    link.click()
    expect(navigate).toHaveBeenCalledWith('/incidents?status=Open')
  })
})

describe('Listy rowVariant: statistic, the title', () => {
  it('is the tile\'s antd Statistic title, in the stat card', () => {
    renderStrip()
    expect(tile('Open incidents').classList.contains(styles.statCard)).toBe(true)
    expect(screen.getByText('Open incidents').closest('.ant-statistic-title')).not.toBeNull()
  })

  it('two tiles a row on a phone, an odd last tile across the row', () => {
    // At 390px the strip is a hair under 2 x 156 + gap, so auto-fit made ONE column: five tall cards
    // pushed the first record of /audit ~700px down. jsdom lays out nothing, so the stylesheet is read.
    const sheet = readFileSync(join(__dirname, 'ListView.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const phone = sheet.slice(sheet.indexOf('@media (width <= 480px)'))
    expect(phone).toMatch(/\.statList :global\(\.ant-list-items\)\s*\{[^}]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/s)
    expect(phone).toMatch(/\.statList :global\(\.ant-list-item\):last-child:nth-child\(odd\)\s*\{[^}]*grid-column:\s*1 \/ -1;/s)
  })

  it('tiles in an antd grid of two columns on a phone: an odd last tile across the row, not half of it', () => {
    // The audit page's strip has a `grid` (xs: 2), so it is Row and Col, not the strip above; its fifth tile stood alone beside an empty half.
    const sheet = readFileSync(join(__dirname, 'ListView.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(sheet).toMatch(/@media \(width < 576px\)\s*\{\s*\.statGrid :global\(\.ant-row\) > \[style\*='width: 50%'\]:last-child:nth-child\(odd\)\s*\{[^}]*max-width:\s*100% !important;[^}]*width:\s*100% !important;/s)
  })

  it('reads at a glance: body size, bold, the text colour (not antd\'s 13px muted label)', () => {
    const sheet = readFileSync(join(__dirname, 'ListView.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const rule = sheet.match(/\.statCard :global\(\.ant-statistic \.ant-statistic-title\)\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toMatch(/color:\s*var\(--text-color\);/)
    expect(rule).toMatch(/font-size:\s*var\(--krateo-text-body\);/)
    expect(rule).toMatch(/font-weight:\s*var\(--font-weight-bold\);/)
  })
})

describe('Listy rowVariant: statistic, tile look and caption links', () => {
  afterEach(() => {
    cleanup()
    navigate.mockReset()
  })
  const items = [{ alertsHref: '/alerts', label: 'Open', value: 3 }]
  const base: ItemTemplate = { primaryText: '{label}', rowVariant: 'statistic', secondaryText: '{value}', subPrimaryText: 'from {alerts} today' }

  it('tileTitleVariant eyebrow, tileSize compact and tileDividers put their classes on the strip, and unset puts none', () => {
    renderStrip({ ...base, tileDividers: true, tileSize: 'compact', tileTitleVariant: 'eyebrow' }, items)
    expect(tile('Open').classList.contains(styles.statEyebrow)).toBe(true)
    expect(tile('Open').classList.contains(styles.statCompact)).toBe(true)
    expect(tile('Open').closest('.ant-list-item')?.classList.contains(styles.statDivided)).toBe(true)
    cleanup()
    renderStrip(base, items)
    expect(tile('Open').classList.contains(styles.statEyebrow)).toBe(false)
    expect(tile('Open').classList.contains(styles.statCompact)).toBe(false)
    expect(tile('Open').closest('.ant-list-item')?.classList.contains(styles.statDivided)).toBe(false)
  })

  it('the eyebrow is uppercase mono, the divider a vertical rule between tiles (stylesheet)', () => {
    const sheet = readFileSync(join(__dirname, 'ListView.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const eyebrow = sheet.match(/\.statEyebrow :global\(\.ant-statistic \.ant-statistic-title\)\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(eyebrow).toMatch(/text-transform:\s*uppercase;/)
    expect(eyebrow).toMatch(/font-family:\s*var\(--font-mono\);/)
    expect(sheet).toMatch(/\.statList \.statDivided \+ \.statDivided\s*\{[^}]*border-inline-start:/s)
  })

  it('a caption token becomes a link, the text around it stays, and the tile\'s navigateTo is unchanged', () => {
    renderStrip({ ...base, navigateTo: '/tile', subPrimaryTextLinks: [{ href: '{alertsHref}', label: 'alerts', token: 'alerts' }] }, items)
    const link = screen.getByRole('link', { name: 'alerts' })
    expect(link.getAttribute('href')).toBe('/alerts')
    expect(link.closest('.ant-typography')?.textContent).toBe('from alerts today')
    link.click()
    expect(navigate).toHaveBeenCalledWith('/alerts')
    expect(navigate).not.toHaveBeenCalledWith('/tile')
    expect(screen.getByRole('link', { name: 'Open' })).toBeTruthy()
  })

  it('a link whose destination resolves empty is dropped, and a javascript: destination is text, not a link', () => {
    renderStrip({ ...base, subPrimaryTextLinks: [{ href: '{missing}', label: 'alerts', token: 'alerts' }] }, items)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('from today')).toBeTruthy()
    cleanup()
    // eslint-disable-next-line no-script-url -- the case is a script destination, which must not become a link
    renderStrip({ ...base, subPrimaryTextLinks: [{ href: 'javascript:alert(1)', label: 'alerts', token: 'alerts' }] }, items)
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('alerts')).toBeTruthy()
  })

  it('without subPrimaryTextLinks a {token} that is no field is dropped as it always was', () => {
    renderStrip(base, items)
    expect(screen.getByText('from today')).toBeTruthy()
  })
})
