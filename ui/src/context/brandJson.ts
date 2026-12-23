/**
 * THE SAVED BRAND: `/config/brand.json`, the file the portal's own `portal-brand` ConfigMap becomes when the chart mounts it
 * beside config.json. Settings writes that ConfigMap; the frontend reads it once with config.json and lets its `login`
 * keys win over the installation's preset (`values.login`), so one source feeds the menu, the sign-in page, the session
 * dialog, the public pages and the tab icon.
 *
 * Read defensively, because it is optional and written by hand and by a form:
 *  - an absent file is not an error. nginx answers a missing path with 404, but a server that falls back to the app's
 *    index.html answers 200 with HTML, so the file is recognised by its CONTENT (a JSON object with a `login` object),
 *    never by the status;
 *  - a value is kept only when it is something an `<img>` may safely show: an `https` address, a path this origin
 *    serves, or a PNG or SVG data address. Anything else (an `http` address, `javascript:`, any other type) is dropped.
 */
export interface SavedBrand {
  logoAlt?: string
  logoUrl?: string
  /** The installation's own name, shown on the sign-in page (see `savedName`). */
  name?: string
  symbolUrl?: string
}

const DATA_IMAGE = /^data:image\/(png|svg\+xml);base64,[A-Za-z0-9+/]+={0,2}$/
const MAX_ADDRESS = 400_000

/** Whether an address is one an `<img>` may be given: https, a root path (not `//host`), or a PNG or SVG data address. */
export const isImageAddress = (value: string): boolean => {
  if (value.length === 0 || value.length > MAX_ADDRESS) { return false }
  if (value.startsWith('data:')) { return DATA_IMAGE.test(value) }
  if (value.startsWith('/')) { return !value.startsWith('//') }
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

/** The longest own name the sign-in page shows; a longer one is cut, never refused. */
export const MAX_NAME = 40

/** An own name as plain text: no control characters, trimmed, cut at MAX_NAME; undefined when nothing is left or it is not a string. */
export const savedName = (value: unknown): string | undefined => {
  if (typeof value !== 'string') { return undefined }
  const plain = [...value].filter((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127).join('').trim()
  return plain === '' ? undefined : [...plain].slice(0, MAX_NAME).join('').trim()
}

/** The saved brand a brand.json text holds, or undefined when the text is not one (a missing file, the app's index.html, bad JSON). */
export const parseSavedBrand = (text: string): SavedBrand | undefined => {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return undefined
  }
  const login = (parsed as { login?: unknown } | null)?.login
  if (!login || typeof login !== 'object' || Array.isArray(login)) { return undefined }
  const { logoAlt, logoUrl, name, symbolUrl } = login as Record<string, unknown>
  const brand: SavedBrand = {}
  if (typeof logoUrl === 'string' && isImageAddress(logoUrl)) { brand.logoUrl = logoUrl }
  if (typeof symbolUrl === 'string' && isImageAddress(symbolUrl)) { brand.symbolUrl = symbolUrl }
  const ownName = savedName(name)
  if (ownName) { brand.name = ownName }
  if (typeof logoAlt === 'string' && logoAlt.trim() !== '' && logoAlt.length <= 200) { brand.logoAlt = logoAlt.trim() }
  return Object.keys(brand).length > 0 ? brand : undefined
}

/** brand.json's text, or undefined when it cannot be read: the file is optional, so a failure is the default look, never an error. */
export const fetchSavedBrand = async (path = '/config/brand.json'): Promise<SavedBrand | undefined> => {
  try {
    const answer = await fetch(path, { cache: 'no-store' })
    return answer.ok ? parseSavedBrand(await answer.text()) : undefined
  } catch {
    return undefined
  }
}
