/**
 * WHAT MAY BE SAID ABOUT AN ERROR of the program, on the page and in the browser's log: enough to recognise it, and nothing of the person, the
 * place or the program's text. An address can carry a sign-in code, and an error's own words can carry an address, an answer's text or a name.
 */
export interface CrashFacts {
  error: string
  /** The first part of the address only (`/compositions`), as the web server's own log keeps it: the parts after it name people's things. */
  page: string
}

/** The errors whose words the browser writes itself. Any other error can carry anything in its message, so only its kind is said. */
const BROWSER_WORDED: ReadonlySet<string> = new Set(['RangeError', 'ReferenceError', 'TypeError'])
const LONGEST = 160

/** The values of the address the page was opened with: its code has left the address by the time something breaks. */
let opened: string[] = []
export const rememberOpenedAddress = (search: string = window.location.search): void => {
  opened = [...new URLSearchParams(search).values()].filter((value) => value.length > 3)
}

const cleaned = (message: string): string => {
  const [line] = message.split('\n')
  const known = [...opened, ...[...new URLSearchParams(window.location.search).values()].filter((value) => value.length > 3)]
  return known.reduce((text, value) => text.replaceAll(value, '…'), line)
    .replace(/[a-z][a-z0-9+.-]*:\/\/[^\s'"`)]+/gi, '…')
    .replace(/[?&#][\w.~-]+=[^\s&'"`)]*/g, '…')
    .slice(0, LONGEST)
}

export const crashFactsOf = (error: unknown, pathname: string = window.location.pathname): CrashFacts => {
  const kind = error instanceof Error && /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : 'Error'
  const message = error instanceof Error && BROWSER_WORDED.has(kind) ? cleaned(error.message) : ''
  return { error: message || kind, page: `/${pathname.split('/')[1]?.split('%')[0] ?? ''}` }
}

/** The one line the browser's log gets for an error that a page of ours stands in for. On a developer's own server the error itself comes with it. */
export const logCrash = (error: unknown): void => {
  if (import.meta.env.DEV && import.meta.env.MODE !== 'test') { console.error(error) }
  const facts = crashFactsOf(error)
  console.error(`The portal could not draw a part of ${facts.page}: ${facts.error}`)
}
