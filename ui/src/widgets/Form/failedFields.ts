import { createContext, useContext, useEffect, useState } from 'react'

import type { FieldPath } from './fieldDependencies'

/**
 * The fields the last submit failed on, as absolute paths. A new array per failure, so a section or
 * panel holding one opens even if it was the one that failed last time.
 */
export const FailedFieldsContext = createContext<FieldPath[] | null>(null)

/**
 * Every field of the form that holds an error, client or server: the section navigator counts them
 * per section, and an edit that fixes one takes it out. A new array per change.
 */
export const FieldErrorsContext = createContext<FieldPath[]>([])

/**
 * How many failing fields each section of the outline holds: a field belongs to the group its path
 * starts in, else to "Name and location" when it is the root's name or namespace, else to the root's
 * loose values (`__general__`).
 */
export const errorsBySection = (paths: readonly FieldPath[], groupKeys: readonly string[], locationKeys: readonly string[] = []): Map<string, number> => {
  const counts = new Map<string, number>()
  for (const path of paths) {
    let section = '__general__'
    if (groupKeys.includes(String(path[0]))) {
      section = String(path[0])
    } else if (path.length === 1 && locationKeys.includes(String(path[0]))) {
      section = '__location__'
    }
    counts.set(section, (counts.get(section) ?? 0) + 1)
  }
  return counts
}

/**
 * The open panels of an "Advanced" disclosure, opened by a failed submit. Its fields stay mounted
 * while it is collapsed, so they can fail validation while the person sees nothing wrong.
 */
export const useAdvancedPanels = (scope: FieldPath, required: Set<unknown>) => {
  const failed = useContext(FailedFieldsContext)
  const [open, setOpen] = useState<string[]>([])
  useEffect(() => {
    const inside = failed?.some((path) => path.length > scope.length
      && scope.every((part, index) => path[index] === part)
      && !required.has(String(path[scope.length])))
    if (inside) { setOpen(['advanced']) }
  }, [failed])
  return [open, setOpen] as const
}

/**
 * The outline marks the section in view. When a submit fails the first failing field is scrolled to,
 * so the section holding it is the one to mark: `sectionOf` says which that is.
 */
export const useShowFailedSection = (sectionOf: (path: FieldPath) => string, show: (section: string) => void) => {
  const failed = useContext(FailedFieldsContext)
  useEffect(() => {
    const first = failed?.[0]
    if (first !== undefined) { show(sectionOf(first)) }
  }, [failed])
}
