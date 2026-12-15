/**
 * The rail when the agent is NOT LICENSED (licence.ts). Same dock, width and header as the live
 * rail, so opening it from the locked toggle — or from an "Ask Agentiko →" button, via the `?ask=`
 * deep-link — reads as the agent's own surface, switched off. It says what Agentiko does and
 * links to where the licence is bought; nothing else is live (no chat composer, no history).
 *
 * Most people in a tenant cannot buy a licence, so "Ask your administrator" sits beside "Activate licence" and
 * offers a note to copy and send. Which of the two is first for whom would need an admin signal in the user's
 * identity (not there yet), so today both show to everyone.
 *
 * Neutral on purpose: no brand gradient, the gecko in grey. The one coloured control is
 * "Activate licence", in the brand gradient under white — it IS the way to switch the agent on.
 */

import { useState } from 'react'
import { CopyToClipboard } from 'react-copy-to-clipboard-ts'

import gekoThinking from '../../assets/images/agentiko/geko-thinking.webp'
import { type AppMessageKey, useTranslation } from '../../i18n'

import styles from './AgentikoRail.module.css'
import { CheckIcon, CloseIcon, CollapseIcon, LockIcon } from './icons'
import { AGENTIKO_LICENCE_URL } from './licence'
import { railRef } from './railFocus'
import { useCanActivateLicence } from './useLicenceAccess'

const CAPABILITIES: AppMessageKey[] = [
  'app.agentiko.locked-rail.capability.explains',
  'app.agentiko.locked-rail.capability.proposes',
  'app.agentiko.locked-rail.capability.drafts',
]

// `width` is px, or '100%' when the rail takes the whole width (a phone); `sheet` lays it over the
// page on a tablet, closed by a ✕ (railLayout.ts, AgentikoRail.tsx).
const AgentikoLockedRail = ({ onClose, open, sheet, width }: { onClose: () => void; open: boolean; sheet: boolean; width: number | string }) => {
  const { t } = useTranslation()
  const canActivate = useCanActivateLicence(open)
  const [asking, setAsking] = useState(false)
  const [copied, setCopied] = useState(false)
  const note = t('app.agentiko.locked-rail.ask-admin.note', { url: AGENTIKO_LICENCE_URL })
  return (
    <aside
      aria-label={t('app.agentiko.brand.name')}
      className={`${styles.apRail} ${styles.apLockedRail} ${open ? styles.open : ''} ${open && sheet ? styles.sheet : ''}`}
      data-testid='agentiko-locked-rail'
      inert={!open}
      ref={railRef}
      style={open ? { width } : undefined}
    >
      <div className={styles.apRailInner}>
        <div className={styles.apHead}>
          <span className={styles.apTitle}><LockIcon className={styles.apLockedIcon} size={16} />{t('app.agentiko.brand.name')}</span>
          <span className={styles.apSpacer} />
          <button aria-label={sheet ? t('app.agentiko.rail.close') : t('app.agentiko.rail.collapse')} className={styles.apIc} onClick={onClose} title={sheet ? t('app.agentiko.rail.close') : t('app.agentiko.rail.collapse')} type='button'>
            {sheet ? <CloseIcon /> : <CollapseIcon />}
          </button>
        </div>
        <div className={styles.apLocked}>
          <img alt='' className={styles.apLockedMascot} decoding='async' height={110} src={gekoThinking} width={92} />
          <div className={styles.apLockedTitle}>{t('app.agentiko.locked-rail.title')}</div>
          <p className={styles.apLockedText}>{t('app.agentiko.locked-rail.text')}</p>
          <ul className={styles.apLockedList}>
            {CAPABILITIES.map((capability) => (
              <li key={capability}><CheckIcon className={styles.apLockedCheck} size={14} />{t(capability)}</li>
            ))}
          </ul>
          {/* Shown unless the portal says, definitely, that this person may not switch the licence on (licenceAccess.ts). */}
          {canActivate ? (
            <a className={styles.apLockedCta} href={AGENTIKO_LICENCE_URL} rel='noopener noreferrer' target='_blank'>
              {t('app.agentiko.locked-rail.activate')}
            </a>
          ) : <p className={styles.apLockedNote} data-testid='agentiko-admin-only'>{t('app.agentiko.locked-rail.admin-only')}</p>}
          {canActivate ? (
            <button aria-expanded={asking} className={styles.apLockedAsk} onClick={() => { setAsking(!asking) }} type='button'>
              {t('app.agentiko.locked-rail.ask-admin.button')}
            </button>
          ) : null}
          {asking || !canActivate ? (
            <div className={styles.apLockedAskCard} data-testid='agentiko-ask-admin'>
              <div className={styles.apLockedAskHead}>{t('app.agentiko.locked-rail.ask-admin.heading')}</div>
              <p className={styles.apLockedAskText}>{note}</p>
              <CopyToClipboard onCopy={() => { setCopied(true) }} text={note}>
                <button className={styles.apLockedAsk} type='button'>{copied ? t('app.agentiko.locked-rail.ask-admin.copied') : t('app.agentiko.locked-rail.ask-admin.copy')}</button>
              </CopyToClipboard>
            </div>
          ) : null}
          <p className={styles.apLockedNote}>{t('app.agentiko.locked-rail.note')}</p>
        </div>
      </div>
    </aside>
  )
}

export default AgentikoLockedRail
