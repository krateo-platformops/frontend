/**
 * A confirmation whose sentence needs a name that could not be read is not written around the phrase that stands for it:
 * that title or message gives way to a general sentence and one line names the field. What needs no such name stays.
 */
import type { JSONSchema4 } from 'json-schema'
import { afterEach, describe, expect, it } from 'vitest'

import { buildConfirmModalProps } from '../../hooks/confirmModalProps'
import { resolveMessageKeys, setLocale } from '../../i18n'
import type { WidgetAction } from '../../types/Widget'

import { type FilledConfirmation, withResolvedFields } from './confirmationFields'
import { createOptionRegistry } from './fieldOptions'

type RestAction = WidgetAction & { type: 'rest' | 'service' }

afterEach(async () => { await setLocale('en') })

// "Type {name} to confirm": one placeholder, so a title or message with this key needs the name.
const KEY = 'app.common.action-confirmation.type-to-confirm.label'
const PHRASE = 'Couldn’t check this choice'

const schema: JSONSchema4 = {
  properties: {
    note: { title: 'Note', type: 'string' },
    others: { title: 'Others', type: 'string' },
    target: { title: 'Composition', type: 'string' },
  },
  type: 'object',
}

/** Fields that pick from a list a RESTAction returns, the list not read. */
const unreadable = (...names: string[]) => {
  const registry = createOptionRegistry()
  for (const name of names) { registry.setPicks([name], true) }
  return registry
}

const filled = (confirmation: Record<string, unknown>, values: Record<string, unknown>, optionLabels = unreadable('target', 'others')) => {
  const action = resolveMessageKeys({ confirmation: { okLabel: 'Share', ...confirmation }, headers: [], id: 'share', resourceRefId: 'ref', type: 'rest' } as unknown as RestAction)
  return withResolvedFields(action, values, { optionLabels, schema }).confirmation as FilledConfirmation
}

const ONE = { fields: [{ field: 'target', param: 'name' }] }

describe('a name that could not be read', () => {
  it('the title that needs it gives way to the general sentence, the message stays, and a line names the field', () => {
    const out = filled({ ...ONE, message: 'They keep their access.', title: 'Share it?', titleKey: KEY }, { target: 'a|1' })
    expect(out.title).toBe('Confirm this change.')
    expect(out.message).toBe('They keep their access.')
    expect(out.uncheckedLine).toBe('Couldn’t check this choice: Composition.')
  })

  it('the message that needs it gives way, the title stays', () => {
    const out = filled({ ...ONE, message: 'Share it.', messageKey: KEY, title: 'Share?' }, { target: 'a|1' })
    expect(out.title).toBe('Share?')
    expect(out.message).toBe('Confirm this change.')
  })

  it('both need it: the general sentence once', () => {
    const out = filled({ ...ONE, message: 'm', messageKey: KEY, title: 't', titleKey: KEY }, { target: 'a|1' })
    expect(out.title).toBe('Confirm this change.')
    expect(out.message).toBeUndefined()
  })

  it('several fields are named together, and nowhere is the phrase or the raw value written', () => {
    const out = filled({ fields: [{ field: 'target', param: 'name' }, { field: 'others', param: 'more' }], message: 'm', title: 't', titleKey: KEY }, { others: 'b|2', target: 'a|1' })
    expect(out.uncheckedLine).toBe('Couldn’t check these choices: Composition and Others.')
    expect(`${out.title} ${out.message ?? ''}`).not.toMatch(/a\|1|b\|2|unread|Couldn’t check this choice to/)
  })

  it('in Italian', async () => {
    await setLocale('it')
    const out = filled({ ...ONE, message: 'm', title: 't', titleKey: KEY }, { target: 'a|1' })
    expect(out.title).toBe('Conferma questa modifica.')
    expect(out.uncheckedLine).toBe('Impossibile verificare questa scelta: Composition.')
  })

  it('a name that was read changes nothing', () => {
    const out = filled({ fields: [{ field: 'note', param: 'name' }], message: 'm', title: 't', titleKey: KEY }, { note: 'maria' })
    expect(out.title).toBe('Type maria to confirm')
    expect(out.uncheckedLine).toBeUndefined()
  })

  it('the dialog shows the line before the chart’s note, and Confirm stays usable', () => {
    const out = filled({ ...ONE, message: 'm', note: 'Kept for 7 days.', title: 't', titleKey: KEY }, { target: 'a|1' })
    const props = buildConfirmModalProps(undefined, () => undefined, () => undefined, out)
    const body = props.content as { props: { confirmation: { note?: string } } }
    expect(body.props.confirmation.note).toBe('Couldn’t check this choice: Composition. Kept for 7 days.')
    expect(props.okButtonProps?.disabled).not.toBe(true)
    expect(JSON.stringify(out.messageParams ?? {})).not.toContain('unread')
    expect(out.titleParams).toEqual({ name: PHRASE })
  })
})
