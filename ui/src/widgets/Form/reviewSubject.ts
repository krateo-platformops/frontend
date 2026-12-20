/** "Review · <blueprint or kind>": the schema's own title (a blueprint's), else the kind the action writes. */
export const reviewSubjectOf = (schemaTitle: unknown, payloadKind: unknown): string | undefined => {
  if (typeof schemaTitle === 'string' && schemaTitle.trim()) { return schemaTitle }
  if (typeof payloadKind === 'string' && payloadKind.trim()) { return payloadKind }
  return undefined
}
