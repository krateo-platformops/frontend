// First: a sign-in stored by an earlier version is trimmed before anything reads it.
import './utils/trimStoredSignIn.ts'
import './otel/loadTimings.ts'
// ORDER IS THE POINT, not style: the first two imports run before the rest of the program is evaluated, and `./startup.ts` starts the
// configuration and the tracing module asking at that moment.
// eslint-disable-next-line import/order -- must run before the program's other modules are evaluated
import { earlyConfig, likelyCatalog, tracingModule } from './startup.ts'
import React, { useLayoutEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'

import App from './App.tsx'
import { ThemeModeProvider } from './context/ThemeModeContext.tsx'
import { i18n } from './i18n'
import { loadCatalog } from './i18n/i18n.ts'
import { likelyLocale } from './i18n/startHint.ts'
import { bootstrapTracing } from './otel/bootstrapTracing.ts'
import { CrashBoundary } from './startPages/CrashBoundary.tsx'
import { logCrash, rememberOpenedAddress } from './startPages/crashFacts.ts'
import { beginStart, startDrawn, startFailed, stylesheetsThere } from './startPages/startPage.ts'
import { installPagePutBack } from './utils/pagePutBack.ts'
import { installStaleChunkReload } from './utils/staleChunkReload.ts'

installStaleChunkReload()
installPagePutBack()

/** The first drawing is on the screen, whatever it is: index.html's own page has done its part. */
const Drawn = () => {
  useLayoutEffect(startDrawn, [])
  return null
}

function mount(): void {
  // The person pressed "Try again" on the page that said the portal did not load, and is on the way there.
  if (!beginStart()) { return }
  rememberOpenedAddress()
  ReactDOM.createRoot(document.getElementById('root')!, {
    // React writes an error to the log whole, its words and the program's lines with it; the log gets one line that names neither (crashFacts.ts).
    onCaughtError: logCrash,
    onUncaughtError: (error) => { logCrash(error); startFailed() },
  }).render(
    <React.StrictMode>
      <I18nextProvider i18n={i18n}>
        <ThemeModeProvider>
          <CrashBoundary>
            <App />
          </CrashBoundary>
          <Drawn />
        </ThemeModeProvider>
      </I18nextProvider>
    </React.StrictMode>
  )
}

// The configuration and the tracing module were asked for at the first line (startup.ts); mount waits for the slower of the two
// (and, when the browser asks for a language other than the default, for that language's catalog, so the first paint is in it). The file
// is only FETCHED by startup.ts; it is registered with i18next here, before the first render, so the language switch of the sign-in page
// happens in the very call that asks for it, as it did when the catalog was in the program (no frame of English first). A file that cannot be
// had is not an error here: the page draws in English and the switch asks again and says so.
// The stylesheets are waited for here because they no longer hold back the browser's drawing (vite.config.ts): index.html's text stands until then.
void Promise.all([stylesheetsThere(), bootstrapTracing(earlyConfig.configJson, tracingModule), likelyCatalog.then(() => loadCatalog(likelyLocale())).catch(() => undefined)]).finally(mount)
