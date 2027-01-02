import YamlBlock from '../src/components/YamlBlock'

import type { Fixtures } from './harness'

/**
 * `?fixture=scroll-region`: the shared YAML block between two buttons, once short (it fits) and once longer than its box, inside a panel that
 * cuts off what hangs over its edge, as the drawers and dialogs that show it do. scrollRegion.spec.ts walks it with the keyboard.
 */
const long = Object.fromEntries(Array.from({ length: 40 }, (_, index) => [`key${index}`, `value ${index}`]))

export const fixtures: Fixtures = {
  'scroll-region': () => (
    <div style={{ display: 'grid', gap: 16, width: 480 }}>
      <button type='button'>First</button>
      <div style={{ overflow: 'hidden' }}><YamlBlock label='Short' value={{ replicas: 1 }} /></div>
      <button type='button'>Between</button>
      <div data-testid='clip' style={{ overflow: 'hidden' }}><YamlBlock label='Long' value={long} /></div>
      <button type='button'>Last</button>
    </div>
  ),
}
