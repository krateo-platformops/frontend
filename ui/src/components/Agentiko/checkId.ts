/**
 * THE IDS A CHECKED DRAFT IS PASSED BY. Pure, with no imports: the builder gate bundles this file, so the gate
 * and the portal compute an id with the same code.
 *
 * A specialist's gate names each verdict by the hash of what it judged (`checkId`). Agentiko hands that id to
 * the portal instead of retyping the draft, and the portal takes the draft from the specialist's own call and
 * checks it hashes to the id (chartCheck.ts).
 */

/** A stable hash of a tree, keys sorted, so two equal trees hash equal however they were built. */
export const treeHash = (files: Readonly<Record<string, string>>): string => {
  const canonical = JSON.stringify(Object.keys(files).sort().map((path) => [path, files[path]]))
  // FNV-1a, two 32-bit lanes (different offset bases) → 16 hex characters. Not a security hash: it
  // only has to tell "the tree Preview rendered" from "an edited tree".
  let laneA = 0x811c9dc5
  let laneB = 0x01000193 ^ 0x5bd1e995
  for (let index = 0; index < canonical.length; index += 1) {
    const code = canonical.charCodeAt(index)
    laneA = Math.imul(laneA ^ code, 0x01000193) >>> 0
    laneB = Math.imul(laneB ^ code, 0x01000193 ^ 0x2545) >>> 0
  }
  return `${laneA.toString(16).padStart(8, '0')}${laneB.toString(16).padStart(8, '0')}`
}

const sortedKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(sortedKeys)
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return Object.fromEntries(Object.keys(record).sort().map((key) => [key, sortedKeys(record[key])]))
  }
  return value
}

/**
 * JSON with every object's keys sorted. The gate reads a draft as the agent runtime sent it and the portal reads
 * the same call back from the session store, and the two may order keys differently.
 */
export const canonicalJson = (value: unknown): string => JSON.stringify(sortedKeys(value))

/** The file name a draft of objects is hashed under. */
export const DRAFT_CHECK_FILE = 'draft.json'

/** The checkId of a draft of objects (validate_draft's `files`): the treeHash of its canonical JSON. */
export const draftCheckId = (objects: readonly unknown[]): string => treeHash({ [DRAFT_CHECK_FILE]: canonicalJson(objects) })
