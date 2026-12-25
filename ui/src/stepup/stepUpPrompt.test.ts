// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'

import { buildStepUpPromptProps } from './stepUpPrompt'

describe('the "Additional verification required" dialog', () => {
  it('the installer’s own label (a gerund phrase) reads as the subject of the sentence', () => {
    const content = buildStepUpPromptProps({ label: 'Approving or rejecting an access request' }, vi.fn(), vi.fn()).content as string
    expect(content).toMatch(/^Approving or rejecting an access request needs a stronger sign-in than this session has\./)
  })

  it('says what needs it, that the person will leave and come back, and that nothing was changed', () => {
    const props = buildStepUpPromptProps({ label: 'Approving an access request' }, vi.fn(), vi.fn())
    expect(props.title).toBe('Additional verification required')
    expect(props.content).toBe('Approving an access request needs a stronger sign-in than this session has. You’ll go to your sign-in provider and come back to this page. Nothing has been changed yet.')
    expect(props.okText).toBe('Continue to verification')
    expect(props.cancelText).toBe('Cancel')
  })

  it('a list entry with no label still reads', () => {
    expect(buildStepUpPromptProps({}, vi.fn(), vi.fn()).content).toMatch(/^This action needs a stronger sign-in/)
  })

  it('after a verification ran out it says when', () => {
    const at = new Date(2026, 11, 9, 15, 2).getTime()
    const content = buildStepUpPromptProps({ expiredAt: at, label: 'Approving an access request', locale: 'en-GB' }, vi.fn(), vi.fn()).content as string
    expect(content).toMatch(/^Your verification ran out at 15:02\. Approving an access request needs a stronger sign-in/)
  })

  it('says so when part of a write set was already written, and never says "nothing has been sent" then', () => {
    const one = buildStepUpPromptProps({ applied: 1, label: 'Approving an access request' }, vi.fn(), vi.fn()).content as string
    expect(one).toContain('1 earlier change was already applied and will not be undone, and the rest was not sent. Verifying will not repeat it.')
    expect(one).not.toContain('Nothing has been changed')
    expect(buildStepUpPromptProps({ applied: 3 }, vi.fn(), vi.fn()).content as string).toContain('3 earlier changes were already applied and will not be undone, and the rest was not sent. Verifying will not repeat them.')
    expect(buildStepUpPromptProps({ applied: 0 }, vi.fn(), vi.fn()).content as string).toContain('Nothing has been changed yet')
  })

  it('Continue and Cancel are the only ways out, and they call what they were given', () => {
    const ok = vi.fn()
    const cancel = vi.fn()
    const props = buildStepUpPromptProps({}, ok, cancel)
    props.onOk?.()
    props.onCancel?.()
    expect(ok).toHaveBeenCalledTimes(1)
    expect(cancel).toHaveBeenCalledTimes(1)
  })
})
