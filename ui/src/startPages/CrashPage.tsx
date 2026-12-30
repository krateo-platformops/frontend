import { Button, ConfigProvider } from 'antd'
import { useEffect, useState } from 'react'
import { useRouteError } from 'react-router'

import { useThemeMode } from '../context/ThemeModeContext'
import { useLocale } from '../i18n'
import { getAntdTheme } from '../theme/themeSeeds'
import { formatMoment } from '../utils/dateFormat'

import { crashFactsOf, logCrash } from './crashFacts'
import { plainButton, PortalNotice } from './PortalNotice'
import styles from './PortalNotice.module.css'
import { startLanguage, startText } from './startPage'

const onSignInReturn = (): boolean => /^\/auth\/?$/.test(window.location.pathname)

const tryAgain = (): void => {
  if (onSignInReturn()) {
    window.location.replace('/login')
    return
  }
  window.location.reload()
}

/**
 * Something in the portal broke while it was drawn. A whole page in place of the router's own ("Unexpected Application Error!" and program
 * lines). What it knows of the error stands under "Details" (crashFacts.ts says what may be said). Both ways on load the portal afresh, because
 * what broke may still be in memory; on the return of a sign-in "Try again" starts a new one, since the code of this one is used up or gone.
 */
export const CrashPage = ({ error, onRetry, outside = false }: {
  error: unknown
  /** What "Try again" does when nothing is broken in memory, in place of loading the portal afresh. The button is busy until it settles. */
  onRetry?: () => Promise<unknown>
  /** It broke outside the pages, before any of them had chosen a language. */
  outside?: boolean
}) => {
  const [busy, setBusy] = useState(false)
  const { mode, seeds } = useThemeMode()
  // Read once, while the page that broke is still counted: when it goes, the platform's own colours go with it (widgets/Theme).
  const [own] = useState(() => (seeds?.colorPrimary ? seeds : undefined))
  const [facts] = useState(() => ({ ...crashFactsOf(error), at: new Date() }))
  // Read at every drawing, never kept: the page can be there, still hidden, before the signed-in person's language is known (i18n/LocaleBoot).
  const locale = useLocale()
  const language = outside && locale === 'en' ? startLanguage() : locale

  useEffect(() => {
    if (!onSignInReturn() || !new URLSearchParams(window.location.search).has('code')) { return }
    window.history.replaceState(window.history.state, '', window.location.pathname)
  }, [])

  const rows = [
    [startText('app.shell.start.crash.error', language), facts.error],
    [startText('app.shell.start.crash.page', language), facts.page],
    [startText('app.shell.start.crash.version', language), __APP_VERSION__],
    // Counted from another year, so the year is always written: this line is sent on and read later.
    [startText('app.shell.start.crash.time', language), formatMoment(facts.at, { locale: language, now: 0 })],
  ]
  const page = (
    <PortalNotice
      actions={(
        <>
          <Button
            className={own ? undefined : plainButton}
            loading={busy}
            onClick={() => {
              if (!onRetry) {
                tryAgain()
                return
              }
              setBusy(true)
              void onRetry().catch(() => undefined).finally(() => { setBusy(false) })
            }}
            type='primary'
          >
            {startText('app.shell.start.retry', language)}
          </Button>
          <Button onClick={() => { window.location.assign('/') }}>{startText('app.auth.not-found.go-to-first', language)}</Button>
        </>
      )}
      footer={(
        <details className={styles.details}>
          <summary>{startText('app.shell.start.crash.details', language)}</summary>
          <dl className={styles.facts}>
            {rows.map(([name, value]) => [<dt key={`${name}-name`}>{name}</dt>, <dd key={`${name}-value`}>{value}</dd>])}
          </dl>
        </details>
      )}
      icon='triangle-exclamation'
      language={language}
      text={startText('app.shell.start.crash.text', language)}
      title={startText('app.shell.start.crash.title', language)}
    />
  )
  return own ? <ConfigProvider theme={getAntdTheme(mode, own)}>{page}</ConfigProvider> : page
}

/** Named, because a name is all that is said of an error whose words are not the browser's own (crashFacts.ts). */
const EMPTY_FRAME = Object.assign(new Error('the frame of the portal has nothing to draw'), { name: 'EmptyFrame' })

/**
 * The portal's own frame came without anything to draw. No error is thrown for that, so no boundary sees it: WidgetRenderer asks for this.
 * Nothing broke in the program, so "Try again" only reads the frame again, and what stands beside it (a text not yet sent to Agentiko) stays.
 */
export const EmptyFrame = ({ onRetry }: { onRetry: () => Promise<unknown> }) => {
  useEffect(() => { logCrash(EMPTY_FRAME) }, [])
  return <CrashPage error={EMPTY_FRAME} onRetry={onRetry} />
}

/** The page of a route that broke: every route of the table has it (context/RoutesProvider.tsx). */
export const RouteCrash = () => <CrashPage error={useRouteError()} />
