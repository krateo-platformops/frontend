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
