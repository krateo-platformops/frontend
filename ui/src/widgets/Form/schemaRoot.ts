import type { JSONSchema4 } from 'json-schema'
import { createContext } from 'react'

/**
 * The whole schema a field belongs to, for what a field cannot see from its own node: the title
 * of the field its options depend on, and whether that dependency runs in a cycle.
 */
export interface SchemaRoot {
  schema: JSONSchema4
  /** `templateKey`s of fields caught in a `dependsOn` cycle (see `collectDependencies`) */
  cyclic: Set<string>
  /**
   * YAML a person has typed that does not parse, by the field's path: the field's rule reads it, so a
   * submit is refused while the text on screen is not what the field holds (YamlValueInput.tsx).
   */
  yamlProblems: Map<string, string>
}

export const SchemaRootContext = createContext<SchemaRoot | null>(null)
