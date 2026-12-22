import { Card } from 'antd'

import Steps, { type StepsWidgetData } from '../src/widgets/Steps/Steps'

import type { Fixtures } from './harness'

/**
 * `?fixture=steps-look&count=3|4|6&width=<px>&lang=en|it&mode=light|dark[&orientation=..][&narrow=current][&now=0][&details=0][&who=0][&card=1][&thin=1[&percent=40][&failed=1][&long=1]]`:
 * the one look of the Steps widget, in a box of the given width (the widget measures its own container, not the screen).
 * Long titles and details on purpose: a title that wraps, a step with a message, a failed step among them.
 */
const TEXT = {
  en: [
    { description: 'Pick one of the blueprints below.', title: 'Choose a blueprint', who: 'You' },
    { description: 'A short form. Every field says what it does.', title: 'Fill in its values', who: 'You' },
    { description: 'Usually one to three minutes. You can watch it here.', title: 'Krateo creates the composition and everything it needs', who: 'The platform' },
    { description: 'Its address and details appear when it is ready.', title: 'Open it', who: 'You' },
    { description: 'Share the link with the people who need it.', title: 'Share it', who: 'You' },
    { description: 'Delete it when you no longer need it.', title: 'Clean up', who: 'You' },
  ],
  it: [
    { description: 'Scegli uno dei blueprint qui sotto.', title: 'Scegli un blueprint', who: 'Tu' },
    { description: 'Un breve modulo. Ogni campo dice a cosa serve.', title: 'Compila i suoi valori', who: 'Tu' },
    { description: 'Di solito da uno a tre minuti. Puoi seguirla qui.', title: 'Krateo crea la composition e tutto ciò che serve', who: 'La piattaforma' },
    { description: 'Il suo indirizzo e i suoi dettagli compaiono quando è pronta.', title: 'Aprila', who: 'Tu' },
    { description: 'Condividi il link con chi ne ha bisogno.', title: 'Condividila', who: 'Tu' },
    { description: 'Eliminala quando non ti serve più.', title: 'Ripulisci', who: 'Tu' },
  ],
}

/** The thin form: steps that are only titles. `long` takes the longest titles the portal writes in Italian. */
const THIN = {
  en: ['Validating', 'Creating the resources', 'Waiting for readiness', 'Ready'],
  it: ['Validazione', 'Creazione delle risorse', 'In attesa che sia pronta', 'Pronta'],
}
const THIN_LONG = {
  en: ['Validating', 'Creating', 'Waiting', 'Ready'],
  it: ['Validazione', 'Creazione', 'Attesa', 'Pronta'],
}

export const stepsLook = (params: URLSearchParams) => {
  const lang = params.get('lang') === 'it' ? 'it' : 'en'
  const count = Number(params.get('count') ?? 4)
  const withNow = params.get('now') !== '0'
  if (params.get('thin') === '1') {
    const titles = (params.get('long') === '1' ? THIN : THIN_LONG)[lang].slice(0, count)
    const widgetData = {
      current: count - 2,
      items: titles.map((title, index) => (params.get('failed') === '1' && index === count - 2 ? { status: 'error' as const, title } : { title })),
      ...(params.get('percent') ? { percent: Number(params.get('percent')) } : {}),
    } as unknown as StepsWidgetData
    return (
      <div data-testid='steps' style={{ width: Number(params.get('width') ?? 1240) }}>
        <Card><Steps resourcesRefs={{ items: [] }} uid='visual-steps-thin' widget={{} as never} widgetData={widgetData} /></Card>
      </div>
    )
  }
  const items = TEXT[lang].slice(0, count).map((item, index) => ({
    ...(params.get('details') === '0' ? { description: undefined } : { description: item.description }),
    ...(params.get('failed') === '1' && index === 2 ? { status: 'error' as const } : {}),
    ...(withNow ? {} : { status: 'wait' as const }),
    title: item.title,
    ...(params.get('who') === '0' ? {} : { who: item.who }),
  }))
  const widgetData = {
    current: 2,
    items,
    ...(params.get('orientation') ? { orientation: params.get('orientation') } : {}),
    ...(params.get('narrow') ? { narrow: params.get('narrow') } : {}),
  } as unknown as StepsWidgetData
  const steps = <Steps resourcesRefs={{ items: [] }} uid='visual-steps-look' widget={{} as never} widgetData={widgetData} />
  return (
    <div data-testid='steps' style={{ width: Number(params.get('width') ?? 1240) }}>
      {params.get('card') === '1' ? <Card>{steps}</Card> : steps}
    </div>
  )
}

/**
 * `?fixture=steps-legacy&width=<px>`: two charts written before the one look, setting nothing new: the Create composition
 * header (`variant: bars`, a link and a sub title on the first step) and a plain antd-style Steps (no variant, `current`).
 * They must look right with no change on their side.
 */
export const stepsLegacy = (params: URLSearchParams) => {
  const wizard = {
    current: 1,
    items: [
      { link: { label: 'Change blueprint', navigateTo: '/compositions/new' }, subTitle: 'v0.4.0', title: 'meetup-site' },
      { description: 'Set parameters', title: 'Configure' },
      { description: 'Review & create', title: 'Review' },
    ],
    variant: 'bars',
  }
  const plain = {
    current: 1,
    items: [{ description: 'Pick a blueprint', title: 'Blueprint' }, { description: 'Fill the form', title: 'Configure' }, { title: 'Create' }],
    size: 'small',
  }
  return (
    <div data-testid='steps' style={{ display: 'flex', flexDirection: 'column', gap: 24, width: Number(params.get('width') ?? 1240) }}>
      {[wizard, plain].map((data, index) => (
        <Steps key={index} resourcesRefs={{ items: [] }} uid={`visual-steps-legacy-${index}`} widget={{} as never} widgetData={data as unknown as StepsWidgetData} />
      ))}
    </div>
  )
}

/** A resourcesRefs entry for the Flex (a vertical stack, `align: stretch`) the spec serves by mock, as the incident page's How to fix step has it. */
const fixRef = {
  allowed: true,
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  id: 'fix',
  name: 'fix',
  namespace: 'krateo-system',
  path: '/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=fix&namespace=krateo-system',
  resource: 'flexes',
  verb: 'GET',
}

/**
 * `?fixture=steps-widget&width=<px>`: a step that carries a widget of its own, served by the spec's mock: as on the incident page,
 * a vertical Flex (`align: stretch`) holding a Markdown whose fenced shell script is a code block with its own copy control. The widget takes the step's full width, not the width of its own text.
 */
const WIDGET_TEXT = {
  en: ['The composition was created.', 'Created', 'A resource is not ready. Run this to see why.', 'How to fix', 'Ready'],
  it: ['La composition è stata creata.', 'Creata', 'Una risorsa non è pronta. Esegui questo per vedere perché.', 'Come risolvere', 'Pronta'],
}

export const stepsWidget = (width: number, lang: 'en' | 'it' = 'en') => (
  <div data-testid='steps' style={{ width }}>
    <Card>
      <Steps
        resourcesRefs={{ items: [fixRef] } as never}
        uid='visual-steps-widget'
        widget={{} as never}
        widgetData={{
          current: 1,
          items: [
            { description: WIDGET_TEXT[lang][0], title: WIDGET_TEXT[lang][1] },
            { resourceRefId: 'fix', title: WIDGET_TEXT[lang][3] },
            { title: WIDGET_TEXT[lang][4] },
          ],
        }}
      />
    </Card>
  </div>
)
export const fixtures: Fixtures = {
  'steps-legacy': stepsLegacy,
  'steps-look': stepsLook,
  'steps-widget': (params) => stepsWidget(Number(params.get('width') ?? 1240), params.get('lang') === 'it' ? 'it' : 'en'),
}

export const followsLang = ['steps-look', 'steps-widget']
