// @vitest-environment jsdom
/**
 * THE NAMES OTHER REPOSITORIES' CHARTS USE ARE CARRIED. The sidebar draws the pages' own `krateo.io/nav-icon`, and a page draws the icons
 * its widgets name: one that the program does not carry makes every visit fetch the file with every icon while the page is being read.
 */
import { findIconDefinition, type IconName } from '@fortawesome/fontawesome-svg-core'
import { beforeAll, describe, expect, it } from 'vitest'

import list from '../../scripts/static-icons.charts.txt?raw'

import { installIcons } from './registry'

const names = list.split('\n').map((line) => line.replace(/#.*/, '').trim()).filter(Boolean) as IconName[]

describe('the icons the charts name', () => {
  beforeAll(() => { installIcons() })

  it('includes the ones the sidebar draws from the pages', () => {
    expect(names).toEqual(expect.arrayContaining(['headset', 'pen-ruler', 'robot', 'user-check', 'users']))
  })

  it('are all in the program', () => {
    expect(names.filter((iconName) => !(['fas', 'far', 'fab'] as const).some((prefix) => findIconDefinition({ iconName, prefix })))).toEqual([])
  })
})
