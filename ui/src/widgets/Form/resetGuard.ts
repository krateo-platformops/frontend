import type { JSONSchema4 } from 'json-schema'

/**
 * A Form whose schema holds no field that is shown has nothing a Reset could reset: the form refused because the values it would show could
 * not be read, or one whose every property is hidden. Its Reset is greyed, with the reason, instead of a button that is clicked and does nothing.
 * A composable form (`items`) has its fields in child widgets, not in a schema, so it is never judged here; no schema and no items is the form
 * that says it has nothing to render.
 */
export const nothingToReset = ({ hasItems, hide, properties }: { hasItems: boolean; hide: readonly string[]; properties: Record<string, JSONSchema4> | undefined }): boolean =>
  !hasItems && properties !== undefined && Object.keys(properties).every((key) => hide.includes(key))
