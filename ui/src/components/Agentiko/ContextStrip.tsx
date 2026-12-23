/**
 * The rail's context strip: what Agentiko sees with each message, and the switch that hides it
 * (issue #972). It renders the envelope `collect()` just built, so it shows exactly what the next
 * turn carries: the page while sharing, "Agentiko cannot see this page" while the eye is off.
 *
 * The whole strip is the button, not the 12 px eye. Its visible text stays its accessible name;
 * `aria-pressed` carries the state and the title says what a click does.
 */

import { useContext } from 'react'

import { RoutesContext } from '../../context/RoutesContext'
import { useTranslation } from '../../i18n'

import styles from './AgentikoRail.module.css'
import { EyeIcon, EyeOffIcon } from './icons'
import { agentikoScreenShareStore } from './screenShareStore'
import type { PageContextEnvelope } from './types'

/**
 * The page's own name for the strip: the nav entry's title for the current route (the same words the sidebar shows, in the
 * viewer's language), else the prettified route the envelope carries. A route slug is not a translated name. The model is
 * still sent the envelope's own `focus`; this is only what the person reads.
 */
export const pageNameOf = (context: PageContextEnvelope, menuRoutes: readonly { path: string; title?: string }[] | undefined): string | undefined => {
  const entry = menuRoutes?.find((route) => route.path === context.route && route.title)

  return entry?.title ?? context.focus
}

export const ContextStrip = ({ context }: { context: PageContextEnvelope }) => {
  const { t, tRich } = useTranslation()
  const menuRoutes = useContext(RoutesContext)?.menuRoutes
  const name = pageNameOf(context, menuRoutes)
  const shared = context.screen !== 'hidden'
  const status = context.extras?.status
  const username = context.identity?.username
  return (
    <button
      aria-pressed={shared}
      className={shared ? styles.apCtx : `${styles.apCtx} ${styles.apCtxOff}`}
      data-testid='agentiko-context-strip'
      onClick={() => agentikoScreenShareStore.toggle()}
      title={shared ? t('app.agentiko.rail.context.hide-with-count', { widgets: context.widgets.length }) : t('app.agentiko.rail.context.show')}
      type='button'
    >
      {shared ? <EyeIcon className={styles.apCtxIcon} /> : <EyeOffIcon className={styles.apCtxIcon} />}
      {/* ONE inline text flow beside the icon: the strip is a flex row, so bare text and the <b> would each become a column. */}
      <span className={styles.apCtxText}>
        {shared
          ? tRich('app.agentiko.rail.context.sees-page', { focus: <b>{name}</b> })
          : t('app.agentiko.rail.context.not-seen')}
        {shared && status ? t('app.agentiko.rail.context.item', { value: status }) : null}
        {username ? t('app.agentiko.rail.context.item', { value: username }) : null}
      </span>
    </button>
  )
}
