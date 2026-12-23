// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { brandOf, InstallationLine } from './BrandFrame'

/**
 * The installation's own name on the sign-in line. With an own logo the name replaces the product name ("to <name>"); with the bundled logo
 * the product name stays and the name is the installation tag; no name leaves the line as it was.
 */
afterEach(cleanup)

const lineOf = (login: Parameters<typeof brandOf>[0]) => {
  const { installationName, ownName } = brandOf(login)
  const { container } = render(<InstallationLine installationName={installationName} ownName={ownName} />)
  return container.textContent
}

describe('the sign-in line with an own name', () => {
  it('no name: the product name, as before', () => {
    expect(lineOf(undefined)).toBe('to Krateo PlatformOps')
    expect(lineOf({ logoUrl: '/brand/logo.svg' })).toBe('to Krateo PlatformOps')
  })

  it('an own logo and a name: "to <name>" in place of the product name', () => {
    expect(lineOf({ logoUrl: '/brand/logo.svg', name: 'Acme Cloud' })).toBe('to Acme Cloud')
  })

  it('a name and no own logo: the product name stays, the name follows it', () => {
    expect(lineOf({ name: 'Acme Cloud' })).toBe('to Krateo PlatformOps · Acme Cloud')
  })

  it('a blank name is no name', () => {
    expect(lineOf({ logoUrl: '/brand/logo.svg', name: '   ' })).toBe('to Krateo PlatformOps')
  })

  it('a name beats the preset installation name; the preset stays when there is no name', () => {
    expect(lineOf({ installationName: 'cmp.example.dev', name: 'Acme Cloud' })).toBe('to Krateo PlatformOps · Acme Cloud')
    expect(lineOf({ installationName: 'cmp.example.dev' })).toBe('to Krateo PlatformOps · cmp.example.dev')
    expect(lineOf({ installationName: 'cmp.example.dev', logoUrl: '/brand/logo.svg' })).toBe('to Krateo PlatformOps · cmp.example.dev')
  })

  it('is plain text: markup in the name is shown, not drawn', () => {
    const { container } = render(<InstallationLine ownName='<b>Acme</b>' />)
    expect(container.querySelector('b')).toBeNull()
    expect(container.textContent).toBe('to <b>Acme</b>')
  })
})
