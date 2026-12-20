/**
 * An action's `onSuccessSetExtras` / `onErrorSetExtras`: key -> a `${…}` jq expression over the answer (the same input as
 * `successMessage`), or plain text. Evaluated here into the values the page's action extras take
 * (context/PageActionExtrasContext bounds and stores them). An expression that fails to evaluate sets its key to nothing:
 * a half-answered probe is never read as an answer.
 */
export const evaluateExtras = async (
  declared: Readonly<Record<string, string>> | undefined,
  evaluate: (expression: string) => Promise<unknown>,
): Promise<Record<string, unknown>> => {
  const entries = await Promise.all(Object.entries(declared ?? {}).map(async ([key, source]): Promise<[string, unknown]> => {
    if (!source.startsWith('${')) { return [key, source] }
    try {
      return [key, await evaluate(source)]
    } catch {
      return [key, undefined]
    }
  }))
  return Object.fromEntries(entries.filter(([, value]) => value !== undefined && value !== null))
}

/** Hand the page what `declared` says of the answer, when it declares anything and the context has a page to hand it to. */
export const handExtrasToPage = async (
  declared: Readonly<Record<string, string>> | undefined,
  evaluate: (expression: string) => Promise<unknown>,
  setActionExtras: ((values: Readonly<Record<string, unknown>>) => void) | undefined,
): Promise<void> => {
  if (declared && setActionExtras) { setActionExtras(await evaluateExtras(declared, evaluate)) }
}
