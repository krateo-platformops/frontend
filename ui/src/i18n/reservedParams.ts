/**
 * Message parameter names i18next reads as ITS OWN options (`t(key, { ns: … })`), so a message that names one as a
 * placeholder (`{ns}`) is handed the option, not the value, and shows the raw key. `count` and `ordinal` are
 * deliberately NOT here: they are the plural arguments and are meant to be passed. The list is i18next's TOptions
 * (typescript/options.d.ts) less those two; the catalog test refuses a message that uses one, and the resolver
 * drops the param with a warning.
 */
export const RESERVED_PARAM_NAMES: ReadonlySet<string> = new Set([
  'context', 'defaultValue', 'fallbackLng', 'interpolation', 'joinArrays', 'keyPrefix', 'keySeparator', 'lng', 'lngs',
  'ns', 'nsSeparator', 'postProcess', 'replace', 'returnDetails', 'returnObjects', 'skipInterpolation',
])
