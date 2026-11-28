import { describe, expect, it } from 'vitest'

import { toolNotFoundNudge } from './toolNotFound'

describe('toolNotFoundNudge', () => {
  it('names the verb a reply function-called and asks for the fenced directive', () => {
    const nudge = toolNotFoundNudge("Error: Tool 'navigate' not found")
    expect(nudge).toContain('CALL `navigate` as a function')
    expect(nudge).toContain('fenced portal directive block')
  })

  it('matches the was/is variants and any quote style', () => {
    expect(toolNotFoundNudge('Tool `prefillForm` was not found')).toContain('`prefillForm`')
    expect(toolNotFoundNudge('Tool "controllerPlace" is not found')).toContain('`controllerPlace`')
  })

  it('leaves a real tool typo and an ordinary reply alone', () => {
    expect(toolNotFoundNudge("Tool 'listPodz' not found")).toBeNull()
    expect(toolNotFoundNudge('Opened the page.')).toBeNull()
  })
})
