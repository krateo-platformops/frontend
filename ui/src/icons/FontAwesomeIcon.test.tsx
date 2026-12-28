// @vitest-environment jsdom
import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { FontAwesomeIcon } from './FontAwesomeIcon'
import { installIcons, resetIconsForTests } from './registry'

const sources = import.meta.glob<string>(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.ts', '!/src/**/*.test.tsx'], { eager: true, import: 'default', query: '?raw' })

afterEach(() => { resetIconsForTests() })

describe('FontAwesomeIcon', () => {
  it('draws an icon the program carries, at once, without asking for the file with every icon', () => {
    installIcons()
    render(<FontAwesomeIcon data-testid='icon' icon={['fas', 'lock']} />)
    expect(screen.getByTestId('icon').tagName.toLowerCase()).toBe('svg')
  })

  it('reads a name written as a class (\'fa-lock\'), as a chart writes it, like the library does', () => {
    installIcons()
    render(<FontAwesomeIcon data-testid='icon' icon={'fa-lock' as IconProp} />)
    expect(screen.getByTestId('icon').tagName.toLowerCase()).toBe('svg')
  })

  it('draws an icon the program does not carry once the file with every icon has arrived (nothing before)', async () => {
    installIcons()
    const { container } = render(<FontAwesomeIcon data-testid='icon' fixedWidth icon={['fas', 'dragon']} />)
    expect(screen.queryByTestId('icon')).toBeNull()
    // Its place is held meanwhile: a box of the size the icon will have, so nothing around it moves when the file arrives.
    const box = container.querySelector('[data-icon-pending]') as HTMLElement
    expect(box.style.width).toBe('1.25em')
    expect(box.style.height).toBe('1em')
    await waitFor(() => { expect(screen.getByTestId('icon').tagName.toLowerCase()).toBe('svg') })
    expect(container.querySelector('[data-icon-pending]')).toBeNull()
  })

  it('a name that is in no pack stays undrawn, as it always was', async () => {
    installIcons()
    render(<FontAwesomeIcon data-testid='icon' icon={['fas', 'no-such-icon-anywhere'] as unknown as IconProp} />)
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(screen.queryByTestId('icon')).toBeNull()
  })

  it('only the registry files import the icon packs and the library component: the first page must not carry every icon again', () => {
    const allowed = ['/src/icons/']
    const offenders = Object.entries(sources)
      .filter(([file, text]) => !allowed.some((prefix) => file.startsWith(prefix)) && /from '@fortawesome\/(free-[a-z]+-svg-icons|react-fontawesome)'/.test(text))
      .map(([file]) => file)
    expect(offenders).toEqual([])
  })
})
