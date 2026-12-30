// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { releaseStylesheets } from '../../vite.config'
import en from '../i18n/en.json'
import it_ from '../i18n/it.json'

import { startDrawn, stylesheetsThere } from './startPage'

const page = readFileSync(join(__dirname, '..', '..', 'index.html'), 'utf8')

describe('the page before the program (index.html)', () => {
  it('says what the program says after it, in both languages, so the text does not change when the program takes over', () => {
    for (const catalog of [en, it_]) {
      expect(page).toContain(`loading: '${catalog['app.shell.start.loading']}'`)
      expect(page).toContain(`again: '${catalog['app.shell.start.retry']}'`)
    }
    expect(page).toContain(`<div role="status">${en['app.shell.start.loading']}</div>`)
  })

  it('needs no file of ours and names nobody', () => {
    const own = page.replace('<script type="module" src="/src/index.tsx"></script>', '')
    expect(own).not.toMatch(/(?:src|href)="(?!data:)/)
    expect(own.replace(/krateo-(?:theme-mode|visitor-locale)|krateoStart/g, '')).not.toMatch(/krateo/i)
  })
})

describe('the stylesheets of the built page', () => {
  const LINK = '<link rel="stylesheet" crossorigin href="/assets/index-AAAA.css">'
  const built = releaseStylesheets(`<html lang="en" data-start>${LINK}`)

  it('hold nothing back, and are asked for with the priority they had', () => {
    document.head.innerHTML = built
    const [preload, sheet] = document.head.querySelectorAll('link')
    expect([preload.rel, preload.getAttribute('as'), preload.getAttribute('href')]).toEqual(['preload', 'style', '/assets/index-AAAA.css'])
    expect([sheet.rel, sheet.media, sheet.getAttribute('href')]).toEqual(['stylesheet', 'print', '/assets/index-AAAA.css'])
  })

  it('are put in force and waited for before the portal is drawn, whether they arrive or cannot be had', async () => {
    document.head.innerHTML = built.repeat(2)
    let there = false
    const wait = stylesheetsThere().then(() => { there = true })
    const [first, second] = document.head.querySelectorAll<HTMLLinkElement>('link[data-start-style]')
    expect([first.media, second.media]).toEqual(['all', 'all'])
    first.dispatchEvent(new Event('load'))
    await Promise.resolve()
    expect(there).toBe(false)
    second.dispatchEvent(new Event('error'))
    await wait
    expect(there).toBe(true)
  })

  it('one that had arrived before the program ran is put in force at once, and not named again', async () => {
    document.head.innerHTML = built
    const link = document.head.querySelector<HTMLLinkElement>('link[data-start-style]')!
    Object.defineProperty(link, 'sheet', { value: {} })
    await stylesheetsThere()
    expect(link.media).toBe('all')
    expect(document.head.contains(link)).toBe(true)
  })

  it('stay in force on a page that has no start page, where no program would release them', () => {
    expect(releaseStylesheets(`<html lang="en">${LINK}`)).toBe(`<html lang="en">${LINK}`)
    expect(page).toMatch(/<html\b[^>]*\sdata-start\b/)
  })

  it('need no script in the tag, which a gateway may forbid', () => {
    expect(built).not.toMatch(/\son\w+=/)
  })
})

describe('the end of the start page', () => {
  it('its look goes when the program has drawn, also when its own script never ran', () => {
    document.documentElement.setAttribute('data-start', '')
    startDrawn()
    expect(document.documentElement.hasAttribute('data-start')).toBe(false)
  })
})
