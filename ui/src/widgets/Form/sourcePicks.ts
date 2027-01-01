import type { FormInstance } from 'antd'
import { useEffect, useMemo, useRef } from 'react'

import { type SourceVerdict, usePublicSourceRead } from '../../hooks/usePublicSource'
import { useLocale } from '../../i18n'
import { type PickSpec, type PickState, resolvePick } from '../../utils/sourcePick'

/**
 * A Form's `sourcePicks` (schema): the entry of the `publicSource` list that fits the viewer's language, per pick name, and a way to read
 * the source again. Without `sourcePicks` this returns no picks, and it reads nothing
 * unless `needed` says that something else of the form does (`submitPost.bodyViewerLanguage`), so a form that uses neither is exactly what it was.
 */
const specsOf = (raw: unknown): PickSpec[] => (Array.isArray(raw)
  ? raw.filter((spec): spec is PickSpec => !!spec && typeof spec === 'object' && typeof (spec as PickSpec).name === 'string' && typeof (spec as PickSpec).block === 'string' && typeof (spec as PickSpec).from === 'string')
  : [])

const UNAVAILABLE: PickState = { state: 'unavailable' }

export const useSourcePicks = (sourcePath: string | undefined, rawSpecs: unknown, needed = false): { data: Record<string, unknown> | undefined; pending: boolean; picks: Record<string, PickState>; reload: (() => Promise<unknown>) | undefined; retry: (() => void) | undefined; unavailable: boolean; verdict: SourceVerdict | undefined } => {
  const specs = useMemo(() => specsOf(rawSpecs), [rawSpecs])
  const read = usePublicSourceRead(specs.length || needed ? sourcePath : undefined)
  const locale = useLocale()
  const data = read?.data
  // The read has ended and gave nothing (404, a 5xx, no answer, busy, not JSON): no text is known, so none is drawn and nothing of ours stands in for it.
  const gaveNothing = read !== undefined && data === undefined
  const picks = useMemo(
    () => Object.fromEntries(specs.map((spec) => [spec.name, gaveNothing ? UNAVAILABLE : resolvePick(spec, data, locale)])),
    [specs, data, locale, gaveNothing],
  )
  return { data, pending: specs.length > 0 && read === undefined, picks, reload: read?.reload, retry: read?.retry, unavailable: gaveNothing && specs.length > 0, verdict: read?.verdict }
}

/** What a tick was given for: the version of the entry that is drawn (else its text), or the state of the pick when there is none. */
const identityOf = (state: PickState | undefined): string => {
  if (state?.state !== 'picked') { return state?.state ?? 'none' }
  const { text, version } = state.entry
  return `picked:${String(version ?? text ?? '')}`
}

/**
 * A tick belongs to the text it was given for. When the text a checkbox draws changes (the source arrived after the first draw, was read
 * again, or the viewer's language changed) the box is unticked, so nobody has agreed to a text they did not see. The first draw leaves
 * the form alone.
 */
export const useUntickOnTextChange = (form: FormInstance, checkboxes: ReadonlyArray<{ fromPick?: string; name: string }>, picks: Readonly<Record<string, PickState>>): void => {
  const seen = useRef<Record<string, string>>({})
  useEffect(() => {
    for (const { fromPick, name } of checkboxes) {
      if (!fromPick) { continue }
      const now = identityOf(picks[fromPick])
      const before = seen.current[name]
      seen.current[name] = now
      // Only a box that is ticked is touched: setting a value, even the same one, wipes the warning a 409 just put under the box.
      if (before !== undefined && before !== now && form.getFieldValue(name.split('.')) === true) { form.setFieldValue(name.split('.'), false) }
    }
  }, [form, checkboxes, picks])
}
