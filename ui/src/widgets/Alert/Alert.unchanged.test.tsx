// @vitest-environment jsdom
/**
 * The Alert DOM an existing CR gets, pinned. RECORDED ON `main` before the optional `compact` flag existed, so
 * adding it is proven to change nothing for a CR that does not set it: each shape below renders as it did.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import Alert, { type AlertWidgetData } from './Alert'

const html = (widgetData: AlertWidgetData) =>
  render(<Alert resourcesRefs={{ items: [] }} uid='a' widgetData={widgetData} />).container.innerHTML

const SHAPES: Record<string, AlertWidgetData> = {
  'closable, with an icon': { closable: true, description: 'Some text.', showIcon: true, title: 'Heads up', type: 'info' },
  'error with title and description': { description: 'The write was refused.', title: 'Could not save', type: 'error' },
  'rows and details': { description: 'Two parts.', details: 'The full message.', rows: ['alpha', 'beta'], title: 'Parts', type: 'warning' },
  'tag beside the title': { description: 'It cannot be served.', tag: 'Degraded', title: 'This part', type: 'error' },
  'title only': { title: 'Just a title', type: 'success' },
  'warning banner': { banner: true, description: 'Read this.', title: 'Notice' },
}

describe('Alert renders as it did before `compact`', () => {
  afterEach(() => { cleanup() })
  for (const [name, data] of Object.entries(SHAPES)) {
    it(name, () => { expect(html(data)).toMatchSnapshot() })
  }
})
