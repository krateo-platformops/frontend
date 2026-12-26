import { EllipsisOutlined } from '@ant-design/icons'
import { Button, Dropdown as AntdDropdown } from 'antd'
import { useEffect, useRef, useState } from 'react'

import { focusFirstEntry, moveOverEntries, useMenuKeyboard } from '../../components/MenuKeyboard/useMenuKeyboard'
import WidgetRenderer from '../../components/WidgetRenderer'
import type { WidgetProps } from '../../types/Widget'
import { getEndpointUrl } from '../../utils/utils'

import styles from './Dropdown.module.css'
import type { Dropdown as WidgetType } from './Dropdown.type'
import { InMenuContext } from './InMenuContext'

export type DropdownWidgetData = WidgetType['spec']['widgetData']

/**
 * An overflow menu: a compact "⋯" trigger that opens the actions it holds (the composition detail
 * header's Pause and Delete, approved redesign). Faithful to antd `Dropdown` with `popupRender`: the
 * items are the REAL Button widgets, rendered in a column, so each keeps its action, its
 * confirmation (an app-level modal, so closing the menu does not cancel it) and its permission
 * behaviour (a denied Button renders nothing, as anywhere else).
 *
 * The menu closes when an item is chosen, by mouse or keyboard (a Button widget stops its own click, so this is read in the capture phase). antd keeps a closed menu's content mounted, so a Button
 * whose action is still running is not unmounted under it.
 */
const Dropdown = ({ resourcesRefs, uid, widgetData }: WidgetProps<DropdownWidgetData>) => {
  const { ariaLabel, items, keepMounted, label, placement } = widgetData
  const [open, setOpen] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const { giveBack, onTriggerKeyDown, trigger } = useMenuKeyboard(open, setOpen)

  // Open, the focus goes to the first entry.
  useEffect(() => (open ? focusFirstEntry(() => panel.current) : undefined), [open])

  const children = items
    .map(({ resourceRefId }, index) => {
      const endpoint = getEndpointUrl(resourceRefId, resourcesRefs)
      return endpoint ? <WidgetRenderer key={`${uid}-${index}`} widgetEndpoint={endpoint} /> : null
    })
    .filter(Boolean)

  if (!children.length) {
    return null
  }

  return (
    <AntdDropdown
      forceRender={keepMounted}
      onOpenChange={setOpen}
      open={open}
      placement={placement ?? 'bottomRight'}
      popupRender={() => (
        <div
          className={styles.panel}
          // Capture phase: a Button widget stops its click (a card that is itself clickable must not also react), so the
          // event never bubbles up to the panel. A real entry closes the menu; a disabled one, or the space around the
          // entries, does not. Focus goes back to the menu button first, so the window the entry opens returns it there.
          onClickCapture={(event) => {
            const entry = event.target instanceof Element ? event.target.closest('button, a, [role="button"]') : null
            if (!entry || entry.matches('[disabled], [aria-disabled="true"]')) { return }
            giveBack()
            setOpen(false)
          }}
          onKeyDown={(event) => { if (panel.current) { moveOverEntries(panel.current, event) } }}
          ref={panel}
          role='menu'
          tabIndex={-1}
        >
          <InMenuContext.Provider value>{children}</InMenuContext.Provider>
        </div>
      )}
      trigger={['click']}
    >
      <Button aria-label={ariaLabel} icon={<EllipsisOutlined />} onKeyDown={onTriggerKeyDown} ref={trigger} title={ariaLabel}>
        {label}
      </Button>
    </AntdDropdown>
  )
}

export default Dropdown
