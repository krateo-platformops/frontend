import { FragmentExtrasProvider } from '../src/context/PageRootContext'
import Form from '../src/widgets/Form/Form'

import type { Fixtures } from './harness'

/**
 * `?fixture=form-result-bottom`: a Form whose Result (from the first render, its link extras missing) ends with a button and the
 * plain "text + link" line, as the public pages' expired-link Result does. formResultBottom.spec.ts checks the Result's box ends
 * where its last content ends: no band of its own under it, over the padding of the card or page that closes it.
 */
const formResultBottom = () => (
  <FragmentExtrasProvider value={{}}>
    <div data-testid='form' style={{ width: 480 }}>
      <Form
        resourcesRefs={{ items: [] }}
        uid='fixture-form-result-bottom'
        widget={{} as never}
        widgetData={{
          stringSchema: JSON.stringify({ properties: { email: { type: 'string' } }, type: 'object' }),
          submitPost: {
            path: '/fixture',
            requiresExtras: {
              keys: ['s'],
              result: {
                extra: [
                  { href: '/start', kind: 'button', label: 'Start again' },
                  { href: '/login', kind: 'link', label: 'Sign in', text: 'Already have an account?' },
                ],
                status: 'warning',
                title: 'This link has expired.',
              },
            },
            responses: [],
          },
        } as never}
      />
    </div>
  </FragmentExtrasProvider>
)

export const fixtures: Fixtures = { 'form-result-bottom': formResultBottom }
