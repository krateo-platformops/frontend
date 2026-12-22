// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { Config } from '../../context/ConfigContext'

import { savedBrandMark } from './savedBrandMark'

afterEach(cleanup)

const SVG = 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='
const PNG = 'data:image/png;base64,iVBORw0KGgo='
const config = (brand: Config['brand'], login: Config['login'] = { installationName: 'Acme Platform' }) => ({ brand, login } as Config)

describe('the mark saved in Settings, in the menu\'s brand band', () => {
  it('draws nothing when nothing is saved, so the Layout\'s own brand widget stays', () => {
    expect(savedBrandMark(undefined, false)).toBeUndefined()
    expect(savedBrandMark(config(undefined), false)).toBeUndefined()
    expect(savedBrandMark(config(undefined, { logoUrl: 'https://preset.example.com/a.svg' }), false)).toBeUndefined()
  })

  it('open: the saved logo; collapsed: the saved symbol', () => {
    render(<>{savedBrandMark(config({ logoUrl: SVG, symbolUrl: PNG, logoAlt: 'Acme' }), false)}{savedBrandMark(config({ logoUrl: SVG, symbolUrl: PNG, logoAlt: 'Acme' }), true)}</>)
    const [logo, symbol] = screen.getAllByRole('img')
    expect(logo?.getAttribute('src')).toBe(SVG)
    expect(symbol?.getAttribute('src')).toBe(PNG)
  })

  it('collapsed with no symbol: the first letter of the installation\'s name, never the product\'s', () => {
    render(<>{savedBrandMark(config({ logoUrl: SVG }), true)}</>)
    expect(screen.getByRole('img', { name: 'Acme Platform' }).textContent).toBe('A')
  })

  it('collapsed with no symbol and no name: the Layout\'s own compact widget', () => {
    expect(savedBrandMark(config({ logoUrl: SVG }, {}), true)).toBeUndefined()
  })

  it('open with a symbol only: the Layout\'s own logo widget', () => {
    expect(savedBrandMark(config({ symbolUrl: PNG }), false)).toBeUndefined()
  })
})
