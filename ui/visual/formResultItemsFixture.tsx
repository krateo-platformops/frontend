import { Space } from 'antd'
import { type ReactNode, useMemo } from 'react'

import { FragmentExtrasProvider } from '../src/context/PageRootContext'
import { createPostRefusal } from '../src/transport/allowlistedPost'
import { useWidgetTransport, WidgetTransportProvider } from '../src/transport/widgetTransport'
import Form from '../src/widgets/Form/Form'

import type { Fixtures } from './harness'

/**
 * `?fixture=form-result-items&lang=en|it`: a Form's Result that carries `items`. Two Forms whose link extras are missing
 * (so each shows its Result from the first render, nothing sent): a success Result with a Paragraph and a Button, and
 * an error Result with a one-field Form of its own (the "get a new link" shape). The children are fetched like any
 * widget; formResultItems.spec.ts serves them.
 */
const TEXT = {
  en: {
    errorSub: 'Request a new one below and we will email it to you.',
    errorTitle: 'This link has expired.',
    okSub: 'Your request was sent.',
    okTitle: 'Thanks, we have it.',
  },
  it: {
    errorSub: 'Richiedine uno nuovo qui sotto e te lo invieremo per email.',
    errorTitle: 'Questo link è scaduto.',
    okSub: 'La tua richiesta è stata inviata.',
    okTitle: 'Grazie, abbiamo ricevuto tutto.',
  },
}

const ref = (id: string, resource: string) => ({
  allowed: true,
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  id,
  name: id,
  namespace: 'krateo-system',
  path: `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${id}&namespace=krateo-system`,
  resource,
  verb: 'GET',
})

// A Form says it cannot be sent when its path is not on the install's allowlist: the fixture lists the path its forms post to, and keeps the
// harness's own transport for everything else.
const Allowlisted = ({ children }: { children: ReactNode }) => {
  const inherited = useWidgetTransport()
  const transport = useMemo(() => ({ ...inherited, postRefusal: createPostRefusal(['/fixture']) }), [inherited])

  return <WidgetTransportProvider value={transport}>{children}</WidgetTransportProvider>
}

const base = { stringSchema: JSON.stringify({ properties: { email: { type: 'string' } }, type: 'object' }) }

const form = (testId: string, widgetData: object, refs: ReturnType<typeof ref>[]) => (
  <div data-testid={testId} style={{ width: '100%' }}>
    <Form resourcesRefs={{ items: refs } as never} uid={`fixture-${testId}`} widget={{} as never} widgetData={widgetData} />
  </div>
)

const formResultItems = (params: URLSearchParams) => {
  const text = TEXT[params.get('lang') === 'it' ? 'it' : 'en']
  const submitPost = (result: object) => ({ path: '/fixture', requiresExtras: { keys: ['s'], result }, responses: [] })
  return (
    <Allowlisted>
      <FragmentExtrasProvider value={{}}>
        <Space orientation='vertical' size='large' style={{ width: '100%' }}>
          {form('ok', { ...base, submitPost: submitPost({ items: [{ resourceRefId: 'ok-note' }, { resourceRefId: 'ok-button' }], status: 'success', subtitle: text.okSub, title: text.okTitle }) }, [ref('ok-note', 'paragraphs'), ref('ok-button', 'buttons')])}
          {form('error', { ...base, submitPost: submitPost({ items: [{ resourceRefId: 'error-form' }], status: 'error', subtitle: text.errorSub, title: text.errorTitle }) }, [ref('error-form', 'forms')])}
        </Space>
      </FragmentExtrasProvider>
    </Allowlisted>
  )
}

export const fixtures: Fixtures = { 'form-result-items': formResultItems }
export const followsLang = ['form-result-items']
