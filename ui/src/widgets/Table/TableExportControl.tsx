/**
 * The Table's export control: one button, three formats (snowplow#980, 1.12.62).
 *
 * WHAT IT HAS TO SAY, AND WHY IT IS NOT JUST A DOWNLOAD BUTTON. The three formats behave
 * differently at snowplow's 50,000-row bound, and two of those outcomes are easy to miss:
 *
 *   - csv and json come back TRUNCATED, with `X-Export-Truncated: true`. The file is valid and
 *     holds the first 50,000 rows, so the download succeeds and the person must still be told it
 *     is partial — a silently incomplete export is the failure this feature exists to avoid.
 *   - pdf is never truncated: at the bound it answers 422 with no file at all, so there is nothing
 *     to download and the error is the whole outcome.
 *
 * A plain spinner-then-nothing would read as success in both cases.
 */
import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { App, Button, Dropdown, Tooltip } from 'antd'
import { useState } from 'react'

import { dismissButtonProps } from '../../components/DismissButton'
import { menuTriggerClass } from '../../components/MenuKeyboard/menuTrigger'
import { useMenuKeyboard } from '../../components/MenuKeyboard/useMenuKeyboard'
import { useStaleAnswer } from '../../context/StaleAnswerContext'
import { useTranslation } from '../../i18n'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import { useWidgetTransport } from '../../transport/widgetTransport'

import type { Table as WidgetType } from './Table.type'
import { buildExportRequest, type ExportFormat, exportFilename } from './tableExport'
import { runExport } from './tableExportRun'

type Columns = NonNullable<WidgetType['spec']['widgetData']['columns']>

/** Offered in the order people reach for them: the spreadsheet first. */
const FORMATS: { format: ExportFormat; label: string }[] = [
  { format: 'csv', label: 'CSV' },
  { format: 'json', label: 'JSON' },
  { format: 'pdf', label: 'PDF' },
]

interface TableExportControlProps {
  columns: Columns | undefined
  /** From WidgetProps — the hook that owns this widget's request assembly (url + extras). */
  exportRequestFor: (exportQuery: string) => { url: string; extras: string | null }
  /** Non-empty: what the file will not hold (widgetData `exportIncompleteReason`), asked before it is saved. */
  incompleteReason?: string
  /** Non-empty: why nothing can be exported now (widgetData `exportDisabledReason`); the control is greyed and says it. */
  lockedReason?: string
  onSessionExpired?: () => void
}

const TableExportControl = ({ columns, exportRequestFor, incompleteReason, lockedReason, onSessionExpired }: TableExportControlProps) => {
  const { t } = useTranslation()
  const [running, setRunning] = useState<ExportFormat | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  // Escape and Tab close the menu and the focus is on the button. The header cell around the control keeps its key presses from the
  // column's sort, and with them from antd's own Escape, which listens on the window: this one hears them first.
  const { giveBack, onTriggerKeyDown, trigger } = useMenuKeyboard(menuOpen, setMenuOpen)
  // `App.useApp()`, not `antd/es/app/useApp`: the one that reads the `<App>` a test renders (the `es` path is a second copy of its context). The notices come from it too: the static `notification` hangs outside the ConfigProvider (no theme, no dark mode, antd's own words in English) and ignores the one placement ToastHost sets (top on a phone).
  const { modal, notification } = App.useApp()
  // The export is a read, so it goes through the transport in scope like the table's own read.
  const transport = useWidgetTransport()
  // While the rows on screen are the previous answer, the export would ask with the new filters and could differ from what is shown.
  const stale = useStaleAnswer()
  const locked = lockedReason || (stale ? t('app.widgets.table.export-not-yet') : '')

  // Part of the data could not be read, so the file may be incomplete: asked before it is saved, with Cancel the default.
  const confirmIncomplete = (failedStep: boolean) => new Promise<boolean>((resolve) => {
    modal.confirm({
      autoFocusButton: 'cancel',
      cancelButtonProps: dismissButtonProps,
      cancelText: t('app.common.action.cancel'),
      content: <>
        {incompleteReason ? <div>{incompleteReason}</div> : null}
        {failedStep ? <div>{t('app.widgets.table.export-incomplete-ask.text')}</div> : null}
      </>,
      okText: t('app.widgets.table.export-incomplete-ask.ok'),
      onCancel: () => { resolve(false) },
      onOk: () => { resolve(true) },
      title: t('app.widgets.table.export-incomplete-ask.title'),
    })
  })

  const start = async (format: ExportFormat) => {
    const request = buildExportRequest(columns, format)
    if (!request) {
      // The trigger is not rendered in this case, so reaching here means the columns changed
      // under an open menu. Say something rather than appear to do nothing.
      notification.warning({ message: t('app.widgets.table.export-no-columns') })
      return
    }
    setRunning(format)
    try {
      const { extras, url } = exportRequestFor(request.params)
      const outcome = await runExport(url, extras, format, exportFilename(format), { confirmIncomplete, fetch: transport.fetch, knownIncomplete: Boolean(incompleteReason), onSessionExpired })
      // Both can be true of one file (part not readable for this person AND cut at the row bound): both are said, one line each.
      const said = outcome.ok ? [outcome.incomplete === 'denied' && t('app.widgets.table.export-denied-part'), outcome.truncated && t('app.widgets.table.export-truncated')].filter((line): line is string => typeof line === 'string') : []
      if (said.length > 0) {
        notification.warning({
          description: <>{said.map((line) => <div key={line}>{line}</div>)}</>,
          message: t('app.widgets.table.export-incomplete', { format: format.toUpperCase() }),
        })
      } else if (!outcome.ok && !('sessionExpired' in outcome) && !('cancelled' in outcome)) {
        // The session-expired path already raised the resume modal; a second message there would
        // compete with it for the same corner.
        notification.error({
          description: outcome.message,
          message: t('app.widgets.table.export-failed', { format: format.toUpperCase() }),
        })
      }
    } finally {
      setRunning(null)
    }
  }

  if (locked) {
    return (
      <Tooltip placement='topRight' title={locked}>
        {/* A disabled button takes no focus: the wrapper does, so the reason is reachable from the keyboard. */}
        <span aria-label={`${t('app.widgets.table.export')}: ${locked}`} role='group' tabIndex={0}>
          <Button aria-label={t('app.widgets.table.export')} className={menuTriggerClass} disabled icon={<FontAwesomeIcon icon={['fas', 'download'] as IconProp} />} size='small' type='text' />
        </span>
      </Tooltip>
    )
  }

  return (
    <Dropdown
      autoFocus
      disabled={running !== null}
      menu={{
        items: FORMATS.map(({ format, label }) => ({
          key: format,
          label,
          onClick: () => {
            // The focus is on the button before the export runs: a question that is cancelled returns there.
            giveBack()
            void start(format)
          },
        })),
      }}
      onOpenChange={setMenuOpen}
      open={menuOpen}
      trigger={['click']}
    >
      {/* The control sits at the table's right edge: the tip aligns to it, and steps aside while the menu is open. */}
      <Tooltip open={menuOpen ? false : undefined} placement='topRight' title={t('app.widgets.table.export')}>
        <Button
          aria-label={t('app.widgets.table.export')}
          className={menuTriggerClass}
          icon={<FontAwesomeIcon icon={['fas', 'download'] as IconProp} />}
          loading={running !== null}
          onKeyDown={onTriggerKeyDown}
          ref={trigger}
          size='small'
          type='text'
        />
      </Tooltip>
    </Dropdown>
  )
}

export default TableExportControl
