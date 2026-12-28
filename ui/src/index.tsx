import './otel/loadTimings.ts'
// ORDER IS THE POINT, not style: the first two imports run before the rest of the program is evaluated, and `./startup.ts` starts the
// configuration and the tracing module asking at that moment.
// eslint-disable-next-line import/order -- must run before the program's other modules are evaluated
import { earlyConfig, tracingModule } from './startup.ts'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { I18nextProvider } from 'react-i18next'

import App from './App.tsx'
import { ThemeModeProvider } from './context/ThemeModeContext.tsx'
import { i18n } from './i18n'
import { bootstrapTracing } from './otel/bootstrapTracing.ts'
import { installStaleChunkReload } from './utils/staleChunkReload.ts'

installStaleChunkReload()

function mount(): void {
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <I18nextProvider i18n={i18n}>
        <ThemeModeProvider>
          <App />
        </ThemeModeProvider>
      </I18nextProvider>
    </React.StrictMode>
  )
}

// The configuration and the tracing module were asked for at the first line (startup.ts); mount waits for the slower of the two.
void bootstrapTracing(earlyConfig.configJson, tracingModule).finally(mount)
