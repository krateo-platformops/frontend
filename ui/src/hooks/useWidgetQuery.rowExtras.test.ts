import { describe, expect, it } from 'vitest'

import { buildExtrasParam } from './useWidgetQuery'
import { widgetQueryKey } from './widgetRequest'

const FORM = '/call?apiVersion=widgets.templates.krateo.io%2Fv1beta1&resource=forms&name=fix-tag&namespace=ns'
const keyFor = (extras?: Record<string, unknown>) => widgetQueryKey(FORM, buildExtrasParam(new URLSearchParams(), {}, undefined, undefined, false, extras))

describe('a drawer\'s row extras are part of its widget query key', () => {
  it('two rows are two keys, and the same row is one', () => {
    expect(keyFor({ violationId: 'v-1' })).not.toEqual(keyFor({ violationId: 'v-2' }))
    expect(keyFor({ violationId: 'v-1' })).toEqual(keyFor({ violationId: 'v-1' }))
  })
  it('the extras ride in ?extras= as JSON', () => {
    expect(buildExtrasParam(new URLSearchParams(), {}, undefined, undefined, false, { violationId: 'v-1' })).toBe('{"violationId":"v-1"}')
  })
  it('no extras is the key a widget with none always had', () => {
    expect(buildExtrasParam(new URLSearchParams(), {}, undefined, undefined, false, undefined)).toBe('')
    expect(keyFor(undefined)).toEqual(widgetQueryKey(FORM, ''))
  })
})
