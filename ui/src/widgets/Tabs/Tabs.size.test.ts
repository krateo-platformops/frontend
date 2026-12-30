/**
 * `size` changes the labels' size, not only the tabs' height (frontend#1536). The widget set one label size for every tab, over
 * antd's own per-size sizes, so `small` and `large` read the same. antd marks the root with `ant-tabs-small` / `ant-tabs-large`.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const sheet = readFileSync(join(__dirname, 'Tabs.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

const labelSize = (selector: string): string | undefined => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`${escaped}\\s*\\{([^}]*)\\}`).exec(sheet)?.[1]?.match(/font-size:\s*([^;]+);/)?.[1]?.trim()
}

describe('Tabs size', () => {
  it('small, middle and large give the labels three different sizes', () => {
    const middle = labelSize('.tabs :global(.ant-tabs-tab-btn)')
    const small = labelSize('.tabs:global(.ant-tabs-small) :global(.ant-tabs-tab-btn)')
    const large = labelSize('.tabs:global(.ant-tabs-large) :global(.ant-tabs-tab-btn)')

    expect(middle).toBe('var(--krateo-text-caption)')
    expect(small).toBe('var(--krateo-text-label-sm)')
    expect(large).toBe('var(--krateo-text-body)')
  })
})
