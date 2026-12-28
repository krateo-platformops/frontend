import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Tooltip } from 'antd'
import { useState } from 'react'

import styles from './ListView.module.css'

/**
 * A card's status glyph. With a reason (`status.tooltip`) it is a focusable glyph named by that reason (read from text only a screen
 * reader gets): the reason opens on keyboard focus (focus-visible only, as the bar label does, so a click does not leave it open) and
 * Escape closes it where focus stays (WCAG 2.1.1, 1.4.13). Without one it is plain decoration and not a tab stop.
 */
export const StatusGlyph = ({ color, icon, reason }: { color: string; icon: IconProp; reason?: string }) => {
  const [byFocus, setByFocus] = useState(false)
  const [byHover, setByHover] = useState(false)
  const open = (byFocus || byHover) && Boolean(reason)
  const glyph = <FontAwesomeIcon aria-hidden icon={icon} />
  if (!reason) { return <span className={styles.cardStatus} style={{ color }}>{glyph}</span> }
  return (
    <Tooltip onOpenChange={setByHover} open={open} title={reason}>
      {/* C8 exception: not a control. A focusable glyph whose only key is Escape, to close the reason it discloses. */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <span
        className={styles.cardStatus}
        onBlur={() => { setByFocus(false) }}
        onFocus={(event) => { setByFocus(event.currentTarget.matches(':focus-visible')) }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open) {
            event.stopPropagation()
            setByFocus(false)
            setByHover(false)
          }
        }}
        style={{ color }}
        tabIndex={0}
      >
        {glyph}
        <span className={styles.srOnly}>{reason}</span>
      </span>
    </Tooltip>
  )
}
