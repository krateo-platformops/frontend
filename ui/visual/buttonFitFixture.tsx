import { Button as AntdButton } from 'antd'

import ButtonWidget from '../src/widgets/Button/Button'

import type { Fixtures } from './harness'

/**
 * `?fixture=button-fit&width=<n>&label=short|long&size=small|middle|large&row=1`: the Button widget standing in a box `width` wide (a card on a
 * phone), beside a plain antd button of the same size and the same short label (the height the widget must not fall under). `row=1` puts the
 * box in a flex row beside a second button, as a card header or a toolbar does. buttonFit.spec.ts measures that the widget never leaves the box.
 */
const LABELS = {
  long: 'Richiedi l’accesso in sola lettura per il team analytics di pagamenti',
  short: 'Salva',
} as const

export const buttonFit = (width: number, label: keyof typeof LABELS, size: 'large' | 'middle' | 'small', row: boolean) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 16 }}>
    <div data-testid='plain' style={{ width }}><AntdButton size={size} type='primary'>{LABELS.short}</AntdButton></div>
    <div data-testid='box' style={{ border: '1px solid var(--ant-color-border, #ccc)', borderRadius: 8, boxSizing: 'border-box', display: row ? 'flex' : 'block', gap: 8, padding: 12, width }}>
      <ButtonWidget resourcesRefs={{ items: [] }} uid='fit' widget={{} as never} widgetData={{ actions: { navigate: [{ id: 'go', path: '/compositions', type: 'navigate' }] }, clickActionId: 'go', label: LABELS[label], size, type: 'primary' }} />
      {row && <AntdButton size={size}>Annulla</AntdButton>}
    </div>
  </div>
)

export const fixtures: Fixtures = {
  'button-fit': (params) => buttonFit(Number(params.get('width') ?? 358), params.get('label') === 'short' ? 'short' : 'long', (params.get('size') as 'large' | 'middle' | 'small' | null) ?? 'middle', params.get('row') === '1'),
}
