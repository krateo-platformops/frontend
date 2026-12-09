// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildBlastRadius } from '../components/BlastRadius/buildBlastRadius'

import { buildConfirmModalProps } from './confirmModalProps'

const radius = buildBlastRadius({ path: '/call?resource=accessrequests&apiVersion=identity.example.com%2Fv1&name=req-1&namespace=team-a', payload: { spec: { decision: 'approved' } }, verb: 'PATCH' })

afterEach(cleanup)

describe('the confirm dialog of a gated write the person has verified for', () => {
  it('carries the Verified line above everything else', () => {
    const props = buildConfirmModalProps(radius, vi.fn(), vi.fn(), undefined, undefined, { until: '15:02', username: 'admin@example.com' })
    render(<div>{props.content}</div>)
    expect(screen.getByTestId('step-up-verified').textContent).toBe('✓ Verified as admin@example.com · until 15:02')
  })

  it('without it the props are exactly what they were', () => {
    const plain = buildConfirmModalProps(radius, vi.fn(), vi.fn())
    const withUndefined = buildConfirmModalProps(radius, vi.fn(), vi.fn(), undefined, undefined, undefined)
    expect(JSON.stringify(withUndefined.content)).toBe(JSON.stringify(plain.content))
    render(<div>{plain.content}</div>)
    expect(screen.queryByTestId('step-up-verified')).toBeNull()
  })
})
