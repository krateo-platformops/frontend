/**
 * What a `?tab=` can name a tab by, lower-cased: its stable key (the same in every language), its label (as the viewer reads it) and its
 * resource. One function for the Tabs widget, which opens the tab, and for the prefetch (components/RefChild/renderedChildren.ts), which reads
 * that tab ahead of time: the two must agree on which tab the address means.
 */
export const tabNamesOf = ({ key, label, resourceRefId }: { key?: unknown; label?: unknown; resourceRefId?: unknown }): string[] =>
  [key, label, resourceRefId].map((name) => (typeof name === 'string' ? name : '').trim().toLowerCase()).filter(Boolean)
