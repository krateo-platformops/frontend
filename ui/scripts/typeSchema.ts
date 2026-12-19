/**
 * The schema as the type generator reads it.
 *
 * `anyOf` / `oneOf` whose every branch is only `required` ("give one of these keys") is validation:
 * it adds no shape. json-schema-to-typescript still turns it into `{ [k: string]: unknown } & ...`,
 * which makes every key legal on the type, so a typo in widget code compiles. Such a keyword is
 * dropped here, for the type only; the schema, and the CRD generated from it, keep it.
 */
export type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

const isRequiredOnly = (branch: Json): boolean => (
  typeof branch === 'object' && branch !== null && !Array.isArray(branch)
  && Object.keys(branch).length === 1 && Array.isArray(branch.required)
)

export const withoutRequiredOnlyUnions = (node: Json): Json => {
  if (Array.isArray(node)) { return node.map(withoutRequiredOnlyUnions) }
  if (typeof node !== 'object' || node === null) { return node }
  return Object.fromEntries(Object.entries(node)
    .filter(([key, value]) => !((key === 'anyOf' || key === 'oneOf') && Array.isArray(value) && value.length > 0 && value.every(isRequiredOnly)))
    .map(([key, value]) => [key, withoutRequiredOnlyUnions(value)]))
}
