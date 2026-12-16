import Steps, { type StepsWidgetData } from '../src/widgets/Steps/Steps'

/**
 * `?fixture=steps-look&count=3|4|6&width=<px>&lang=en|it&mode=light|dark[&orientation=..][&narrow=current][&now=0][&details=0]`:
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

export const stepsLook = (params: URLSearchParams) => {
  const lang = params.get('lang') === 'it' ? 'it' : 'en'
  const count = Number(params.get('count') ?? 4)
  const withNow = params.get('now') !== '0'
  const items = TEXT[lang].slice(0, count).map((item, index) => ({
    ...(params.get('details') === '0' ? { description: undefined } : { description: item.description }),
    ...(params.get('failed') === '1' && index === 2 ? { status: 'error' as const } : {}),
    ...(withNow ? {} : { status: 'wait' as const }),
    title: item.title,
    who: item.who,
  }))
  const widgetData = {
    current: 2,
    items,
    ...(params.get('orientation') ? { orientation: params.get('orientation') } : {}),
    ...(params.get('narrow') ? { narrow: params.get('narrow') } : {}),
  } as unknown as StepsWidgetData
  return (
    <div data-testid='steps' style={{ width: Number(params.get('width') ?? 1240) }}>
      <Steps resourcesRefs={{ items: [] }} uid='visual-steps-look' widget={{} as never} widgetData={widgetData} />
    </div>
  )
}
