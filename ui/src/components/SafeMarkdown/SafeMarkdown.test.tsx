// @vitest-environment jsdom
/**
 * Images only from this origin, in both places that render Markdown from data: the Markdown widget and the Agentiko chat.
 * A foreign image is not loaded (there is no <img>): it is its alternative text and its address as a visible link.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'

import Markdown from '../../widgets/Markdown/Markdown'
import { MessageBubble } from '../Agentiko/RailTranscript'

import { isOwnImage, ownOriginPath } from './SafeMarkdown'

afterEach(cleanup)

const PNG = 'data:image/png;base64,iVBORw0KGgo='
const widget = (markdown: string) => render(
  <MemoryRouter><Markdown resourcesRefs={{ items: [] }} uid='m' widget={{} as never} widgetData={{ markdown }} /></MemoryRouter>,
).container
const chat = (text: string) => render(
  <MemoryRouter><MessageBubble message={{ createdAt: 0, id: '1', role: 'assistant', text }} onRetryClaims={() => undefined} streaming={false} /></MemoryRouter>,
).container

const places: Array<[string, (md: string) => HTMLElement]> = [['the Markdown widget', widget], ['the Agentiko chat', chat]]

describe.each(places)('%s', (_name, draw) => {
  it('draws no image from another address: no <img>, the words and the address as a link', () => {
    const container = draw('before ![a chart](https://other.example/pixel.png?d=secret) after')
    expect(container.querySelectorAll('img')).toHaveLength(0)
    const link = screen.getByRole('link', { name: 'https://other.example/pixel.png?d=secret' })
    expect([link.getAttribute('target'), link.getAttribute('rel')]).toEqual(['_blank', 'noopener noreferrer'])
    expect(container.textContent).toContain('a chart')
  })

  it.each([['//other.example/p.png'], [`${'java'}script:alert(1)`], ['data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=']])('draws no image from %s', (src) => {
    expect(draw(`![x](${src})`).querySelectorAll('img')).toHaveLength(0)
  })

  it('draws an image of this origin and a picture inlined in the text', () => {
    const container = draw(`![logo](/assets/logo.png) ![dot](${PNG})`)
    expect([...container.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual(['/assets/logo.png', PNG])
  })

  it('opens another address in a new tab, and says the real host when the words claim another', () => {
    const container = draw('[docs.example.com](https://evil.example/login) and [read this](https://fine.example/x) and [fine.example](https://fine.example/y)')
    const links = [...container.querySelectorAll('a')]
    expect(links.map((anchor) => [anchor.getAttribute('target'), anchor.getAttribute('rel')])).toEqual(Array(3).fill(['_blank', 'noopener noreferrer']))
    expect(container.textContent).toContain('docs.example.com (evil.example)')
    expect(container.textContent).not.toContain('(fine.example)')
    const bold = draw('[**docs.example.com**](https://evil.example/login)')
    expect(bold.textContent).toContain('docs.example.com (evil.example)')
  })
})

const ORIGIN = window.location.origin
describe.each(places)('%s: an absolute address of this origin', (_name, draw) => {
  it('is a page of this app: same tab, through the router, query and hash kept', () => {
    draw(`[the composition](${ORIGIN}/compositions/demo/vm-1?tab=events#top)`)
    const link = screen.getByRole('link', { name: 'the composition' })
    expect(link.getAttribute('href')).toBe('/compositions/demo/vm-1?tab=events#top')
    expect(link.getAttribute('target')).toBeNull()
  })

  it.each([
    ['our host as a prefix of another', `${ORIGIN}.evil.example/x`],
    ['our host as the user name of another address', `${ORIGIN}@evil.example/x`],
    ['the same host on another port', `${ORIGIN}9/x`],
    ['the same host on another scheme', `${ORIGIN.startsWith('https') ? 'http' : 'https'}://${window.location.host}/x`],
    ['a path of this origin that is not a page', `${ORIGIN}/api/x`],
  ])('is NOT ours: %s opens in a new tab', (_case, address) => {
    draw(`[look-alike](${address})`)
    const link = screen.getByRole('link', { name: 'look-alike' })
    expect([link.getAttribute('target'), link.getAttribute('rel')]).toEqual(['_blank', 'noopener noreferrer'])
  })
})

describe('ownOriginPath', () => {
  it('reads the path of an address of exactly this origin and nothing else', () => {
    expect(ownOriginPath('https://app.example/a/b?c=1#d', 'https://app.example')).toBe('/a/b?c=1#d')
    expect(ownOriginPath('https://app.example.evil/a', 'https://app.example')).toBeUndefined()
    expect(ownOriginPath('https://app.example@evil/a', 'https://app.example')).toBeUndefined()
    expect(ownOriginPath('ftp://app.example/a', 'ftp://app.example')).toBeUndefined()
    expect(ownOriginPath('/already/a/path', 'https://app.example')).toBeUndefined()
    expect(ownOriginPath('https://app.example/assets/x.js', 'https://app.example')).toBeUndefined()
    expect(ownOriginPath(undefined)).toBeUndefined()
  })
})

describe('isOwnImage', () => {
  it.each([['/assets/a.png', true], ['/\t/host/a.png', false], ['/\n/host/a.png', false], ['//host/a.png', false], ['/\\host/a.png', false], ['https://host/a.png', false], [`${'java'}script:alert(1)`, false], ['data:image/svg+xml,<svg/>', false], ['data:image/png;base64,AAAA', true], ['data:text/html,x', false], ['', false]])('%s is %s', (src, own) => {
    expect(isOwnImage(src)).toBe(own)
  })
})
