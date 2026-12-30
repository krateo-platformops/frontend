/**
 * The program's side of the page index.html shows before the program is there (its inline script): when the program may draw, and that it has.
 * Without that script (a test, the visual harness, a gateway whose `script-src` allows none in the page) the program does what it can alone.
 */
import { i18n } from '../i18n'
import type { AppMessageKey } from '../i18n/chrome'
import { catalogLoaded, DEFAULT_LOCALE, type Locale } from '../i18n/i18n'
import { resolveMessage } from '../i18n/resolve'
import { likelyLocale } from '../i18n/startHint'

interface StartPage {
  begin: () => boolean
  failed: () => void
}

const startPage = (): StartPage | undefined => (window as Window & { krateoStart?: StartPage }).krateoStart

/** The program is about to draw. False when the person has already left the page that said it did not load. */
export const beginStart = (): boolean => startPage()?.begin() ?? true

/** The program has drawn, so the start page's look goes. */
export const startDrawn = (): void => { document.documentElement.removeAttribute('data-start') }

/** Nothing of the program is left on the screen: the start page says that the portal did not load. After React has let go of the page. */
export const startFailed = (): void => {
  setTimeout(() => startPage()?.failed(), 0)
}

/**
 * Puts the stylesheets the built page names for print only (vite.config.ts, `releaseStylesheets`) in force, and resolves when each has arrived
 * or cannot be had. One that is there already only changes its medium. Any other is named again: whether it is still on its way or failed
 * before the program ran cannot be told from the tag, and a new one always says how it ended (one on its way is not fetched twice).
 */
export const stylesheetsThere = (doc: Document = document): Promise<unknown> => Promise.all(
  [...doc.querySelectorAll<HTMLLinkElement>('link[data-start-style]')].map((link) => {
    if (link.sheet) {
      link.media = 'all'
      return Promise.resolve()
    }
    const again = link.cloneNode() as HTMLLinkElement
    again.media = 'all'
    const ended = new Promise((resolve) => {
      again.addEventListener('load', resolve, { once: true })
      again.addEventListener('error', resolve, { once: true })
    })
    link.replaceWith(again)
    return ended
  }),
)

/**
 * The language of a page that is drawn before anybody decided one: the browser's, as index.html chose it, when its catalog is there. It is
 * only READ: the language in force stays for BrowserLocale and LocaleBoot to decide.
 */
export const startLanguage = (): Locale => {
  const likely = likelyLocale()
  return i18n.isInitialized && catalogLoaded(likely) ? likely : DEFAULT_LOCALE
}

export const startText = (key: AppMessageKey, language: Locale): string => resolveMessage(key, { locale: language, source: 'app' })
