import CardWidget from '../src/widgets/Card/Card'

/**
 * `?fixture=card-header&width=340`: Cards with an eyebrow title and an `extra`, at a width where the two do not fit on one
 * line: the long title must be read in full, with the extra under it (cardHeader.spec.ts). Then a Card whose header fits.
 */
const cardHeaderCase = (name: string, title: string, extra: string, width: number) => (
  <div data-testid={name} style={{ marginBottom: 16, width }}>
    <CardWidget resourcesRefs={{ items: [] }} uid={name} widget={{} as never} widgetData={{ allowedResources: [], extra, items: [], title, titleVariant: 'eyebrow' } as never} />
  </div>
)

/** A header whose extra holds two things: a text and the tooltip's button (the case of a count beside an action). */
const cardHeaderPair = (width: number) => (
  <div data-testid='pair' style={{ marginBottom: 16, width }}>
    <CardWidget resourcesRefs={{ items: [] }} uid='pair' widget={{} as never} widgetData={{ allowedResources: [], extra: '3 di 4 completati', items: [], title: 'Avvio', titleVariant: 'eyebrow', tooltip: 'Che cosa manca' } as never} />
  </div>
)

export const cardHeader = (width: number) => (
  <>
    {cardHeaderCase('long', 'Throughput di riconciliazione', '48 di 120 risorse', width)}
    {cardHeaderCase('short', 'Throughput', '48', width)}
    {cardHeaderPair(width)}
  </>
)

/** A resourcesRefs entry for a Button the spec serves by mock. */
const hideRef = {
  allowed: true,
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  id: 'hide',
  name: 'hide',
  namespace: 'krateo-system',
  path: '/call?resource=buttons&apiVersion=widgets.templates.krateo.io/v1beta1&name=hide&namespace=krateo-system',
  resource: 'buttons',
  verb: 'GET',
}

/**
 * `?fixture=card-header-extra&width=<n>`: a Card whose header holds a title, a question mark (`tooltip`), an `extra` text and
 * an `extraRefId` Button, in a column of the given width on a wide page (the card's own width decides, not the window's).
 * cardHeaderExtra.spec.ts: text and button on one centred line a gap apart, the question mark right after the title.
 */
export const cardHeaderExtra = (width: number) => (
  <div data-testid='card' style={{ width }}>
    <CardWidget
      resourcesRefs={{ items: [hideRef] } as never}
      uid='extra'
      widget={{} as never}
      widgetData={{ allowedResources: ['buttons'], extra: '0 of 4 done', extraRefId: 'hide', items: [], title: 'Get started', titleVariant: 'eyebrow', tooltip: 'Four steps, about five minutes' } as never}
    />
  </div>
)
