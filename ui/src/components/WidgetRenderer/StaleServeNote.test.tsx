// @vitest-environment jsdom
/** The warning a widget shows under itself when nothing around it says it (context/StaleNoteContext). */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { StaleServeNote } from './StaleServeNote'

afterEach(cleanup)

describe('StaleServeNote', () => {
  it('says that recent changes may be missing, and gives no reason', () => {
    render(<StaleServeNote onRetry={vi.fn()} />)

    expect(screen.getByText('Recent changes may be missing.')).not.toBeNull()
    expect(screen.getByRole('status').textContent).toBe('This part may be out of dateRecent changes may be missing.Try again')
  })

  it('says the part may be out of date, and reads it again on Try again', () => {
    const onRetry = vi.fn()
    render(<StaleServeNote onRetry={onRetry} />)

    expect(screen.getByRole('status').textContent).toContain('This part may be out of date')
    fireEvent.click(screen.getByRole('button'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
