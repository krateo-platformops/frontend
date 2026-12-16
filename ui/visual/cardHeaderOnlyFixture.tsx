import CardWidget from '../src/widgets/Card/Card'

/**
 * `?fixture=card-header-only&width=<n>`: a Card whose header holds everything (a title and a status pill) and that has no entry.
 * cardHeaderOnly.spec.ts measures that nothing is drawn under the header but the card's own padding.
 */
export const cardHeaderOnly = (width: number) => (
  <div data-testid='card' style={{ width }}>
    <CardWidget
      resourcesRefs={{ items: [] }}
      uid='header-only'
      widget={{} as never}
      widgetData={{ allowedResources: [], extra: 'Failed', extraStatus: 'error', extraVariant: 'tag', title: 'billing · WebApp · team-a' }}
    />
  </div>
)
