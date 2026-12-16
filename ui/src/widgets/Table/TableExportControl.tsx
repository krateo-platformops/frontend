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
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Button, Dropdown, notification, Tooltip } from 'antd'
import { useState } from 'react'

import { useTranslation } from '../../i18n'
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
  onSessionExpired?: () => void
}

const TableExportControl = ({ columns, exportRequestFor, onSessionExpired }: TableExportControlProps) => {
  const { t } = useTranslation()
  const [running, setRunning] = useState<ExportFormat | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  // The export is a read, so it goes through the transport in scope like the table's own read.
  const transport = useWidgetTransport()

  const start = async (format: ExportFormat) => {
    const request = buildExportRequest(columns, format)
    if (!request) {
      // The trigger is not rendered in this case, so reaching here means the columns changed
      // under an open menu. Say something rather than appear to do nothing.
      notification.warning({ message: t('app.widgets.table.export-no-columns'), placement: 'bottomLeft' })
      return
    }
    setRunning(format)
    try {
      const { extras, url } = exportRequestFor(request.params)
      const outcome = await runExport(url, extras, format, exportFilename(format), { fetch: transport.fetch, onSessionExpired })
      if (outcome.ok && outcome.truncated) {
        notification.warning({
          description: t('app.widgets.table.export-truncated'),
          message: t('app.widgets.table.export-incomplete', { format: format.toUpperCase() }),
          placement: 'bottomLeft',
        })
      } else if (!outcome.ok && !('sessionExpired' in outcome)) {
        // The session-expired path already raised the resume modal; a second message there would
        // compete with it for the same corner.
        notification.error({
          description: outcome.message,
          message: t('app.widgets.table.export-failed', { format: format.toUpperCase() }),
          placement: 'bottomLeft',
        })
      }
    } finally {
      setRunning(null)
    }
  }

  return (
    <Dropdown
      disabled={running !== null}
      menu={{
        items: FORMATS.map(({ format, label }) => ({
          key: format,
          label,
          onClick: () => { void start(format) },
        })),
      }}
      onOpenChange={setMenuOpen}
      trigger={['click']}
    >
      {/* The control sits at the table's right edge: the tip aligns to it, and steps aside while the menu is open. */}
      <Tooltip open={menuOpen ? false : undefined} placement='topRight' title={t('app.widgets.table.export')}>
        <Button
          aria-label={t('app.widgets.table.export')}
          icon={<FontAwesomeIcon icon={['fas', 'download'] as IconProp} />}
          loading={running !== null}
          size='small'
          type='text'
        />
      </Tooltip>
    </Dropdown>
  )
}

export default TableExportControl
