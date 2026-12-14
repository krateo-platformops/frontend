/** Header entry point for the agent — "Agentiko". It renders on every install, so the capability
 * is discoverable, in one of three states:
 *
 * - LICENSED and reachable: the Agentiko pill — the brand gradient under a white label — that
 *   opens and closes the rail.
 * - NOT LICENSED (licence.ts: no agent endpoint, or the installer's AGENTIKO_AVAILABLE="false"):
 *   locked — neutral, with a lock — but CLICKABLE: it opens the rail on the "Activate licence"
 *   panel, which says what the agent does and where to get it.
 * - LICENSED but UNREACHABLE (the probe failed, or agentgateway answered 401/403 for this user, or a
 *   real turn was refused): grayed-out and inert, with the reason ("Agentiko isn't available right
 *   now"). It is `aria-disabled`, not `disabled`, so it keeps keyboard focus and the reason shows (and
 *   is announced) on focus as well as on hover. A dead click that 502s helps nobody, and there is
 *   nothing to buy. It recovers on its own when the probe succeeds again.
 * - LICENSED while the first probe is still out (`checking`): live, as the page's other agent buttons
 *   are; the rail says it is connecting. Nothing has failed, and it must not flash disabled on every load.
 *
 * Sits in HeaderChrome's right slot. */

import { Grid, Tooltip } from 'antd'

import { useTranslation } from '../../i18n'

import { useAgentiko } from './AgentikoProvider'
import styles from './AgentikoToggle.module.css'
import { AgentikoMark, LockIcon } from './icons'
import { railOpenerRef } from './railFocus'

// ⌘ on Mac, Ctrl elsewhere — for the visible hint only; AgentikoProvider's global handler
// accepts both. Mirrors CommandPalette's own ⌘K hint.
const isMac = typeof navigator !== 'undefined' && /mac/i.test(navigator.userAgent)
const shortcutHint = isMac ? '⌘G' : 'Ctrl G'

const AgentikoToggle = () => {
  const { checking, licensed, open, reachable, streaming, toggle } = useAgentiko()
  const compact = Grid.useBreakpoint().sm === false
  const { t } = useTranslation()

  if (!licensed) {
    return (
      <button
        aria-label={t('app.agentiko.toggle.locked-aria')}
        aria-pressed={open}
        className={`${styles.apToggle} ${styles.locked} ${open ? styles.active : ''}`}
        data-testid='agentiko-toggle-locked'
        onClick={toggle}
        ref={railOpenerRef}
        type='button'
      >
        <LockIcon size={13} />
        {t('app.agentiko.brand.name')}
      </button>
    )
  }

  const unreachable = !reachable && !checking
  const button = (
    <button
      aria-busy={streaming}
      aria-disabled={unreachable}
      aria-pressed={open}
      className={`${styles.apToggle} ${open ? styles.active : ''} ${unreachable ? styles.disabled : ''}`}
      onClick={unreachable ? undefined : toggle}
      ref={railOpenerRef}
      type='button'
    >
      <AgentikoMark size={15} />
      {t('app.agentiko.brand.name')}
      {/* A8: the one permanently-visible entry point could not show that a turn was in flight —
          the in-rail caret did it correctly, with three separate comments guarding the token, and
          the toggle never consumed `streaming` at all. So a user who collapsed the rail mid-answer
          had no way to tell the agent was still working.

          Signal Yellow is Tier-2 locked to exactly "Agentiko is EXECUTING" (issue #49), which is
          precisely this state — the same token the rail's caret uses, for the same meaning.

          STATIC, not blinking. The rail's caret blinks because it sits at the end of streaming
          text where motion reads as "more is coming"; a permanent blink in the page header is the
          looping animation G13 objects to — reporting nothing after the first second and moving in
          the corner of the eye of someone trying to read. Presence is the signal here. */}
      {streaming ? <span aria-hidden className={styles.executing} /> : null}
      {/* No point advertising the shortcut while it can't do anything — the global handler
          itself is gated on the same `reachable` flag (AgentikoProvider.tsx). */}
      {/* R1: nor below `sm`, where it is a phone: no keyboard to press it on, and the header
          needs the room for the account menu. */}
      {reachable && !compact ? <kbd className={styles.kbd}>{shortcutHint}</kbd> : null}
    </button>
  )

  if (!unreachable) {
    return button
  }

  // The Tooltip is told to open on focus as well as hover (hover alone is its default), and names itself as the button's description while it shows.
  return <Tooltip title={t('app.agentiko.availability.unavailable-now')} trigger={['hover', 'focus']}>{button}</Tooltip>
}

export default AgentikoToggle
