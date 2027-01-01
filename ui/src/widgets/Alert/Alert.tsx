import { RightOutlined } from '@ant-design/icons'
import { Alert as AntdAlert, Button, Tag } from 'antd'
import { type ReactNode, useId, useState } from 'react'

import { DataLink } from '../../components/AppLink/AppLink'
import DetailsList from '../../components/DetailsList/DetailsList'
import { withTimeTokens } from '../../components/TimeText/withTimeTokens'
import WidgetRenderer from '../../components/WidgetRenderer'
import { useMeasuredWidth } from '../../hooks/useMeasuredWidth'
import { useTranslation } from '../../i18n'
import { getTagStyle } from '../../theme/palette'
import type { WidgetProps } from '../../types/Widget'
import { getEndpointUrl } from '../../utils/utils'

import styles from './Alert.module.css'
import type { Alert as WidgetType } from './Alert.type'

export type AlertWidgetData = WidgetType['spec']['widgetData']

type RowsFold = NonNullable<AlertWidgetData['rowsFold']>
type AlertType = NonNullable<AlertWidgetData['type']>

/**
 * The type antd paints when the CR names none: a banner is a warning, anything else is info. The
 * tag takes the same colour as the box it sits in, so it has to know which one antd chose.
 */
const paintedType = ({ banner, type }: AlertWidgetData): AlertType => type ?? (banner ? 'warning' : 'info')

/**
 * A disclosure inside the alert's body: a real button, so it is reached by Tab and toggled by Enter
 * or Space, and `aria-expanded` announces which way it is; the chevron is aria-hidden so the
 * button's name is just its label. The panel stays in the DOM, hidden, so `aria-controls` always
 * points at something.
 */
const Disclosure = ({ children, className, label, open: initiallyOpen = false }: {
  children: ReactNode
  className?: string
  label: string
  open?: boolean
}) => {
  const id = useId()
  const [open, setOpen] = useState(initiallyOpen)
  return (
    <div className={styles.details}>
      <Button
        aria-controls={id}
        aria-expanded={open}
        className={styles.toggle}
        icon={<RightOutlined aria-hidden className={open ? styles.chevronOpen : styles.chevron} />}
        onClick={() => { setOpen((prev) => !prev) }}
        size='small'
        type='link'
      >
        {label}
      </Button>
      <div className={className} hidden={!open} id={id}>{children}</div>
    </div>
  )
}

/**
 * The message behind the alert, folded away under "Details": the title (and its tag) says what
 * happened, the details say exactly what the server answered. Plain text, line breaks kept, in the
 * alert's own body text once open.
 */
const Details = ({ text }: { text: string }) => {
  const { t } = useTranslation()
  return <Disclosure className={styles.detailsText} label={t('app.widgets.alert.details')}>{text}</Disclosure>
}

/** One line of the rows: text, and a link when `rowItems[].href` is set (the same rule as `detailsItems[].href`, one component). */
interface RowLine {
  href?: string
  text: ReactNode
}

/**
 * The rows: a compact list inside the box. With a fold they sit under a disclosure labelled by the
 * CR; without one they are simply shown. The widget has no length threshold: the page decides.
 */
const Rows = ({ fold, mono, rows }: { fold?: RowsFold; mono?: boolean; rows: RowLine[] }) => {
  const list = (
    <ul className={mono ? styles.rowsMono : styles.rows}>
      {rows.map(({ href, text }, index) => <li key={index}>{href ? <DataLink href={href}>{text}</DataLink> : text}</li>)}
    </ul>
  )
  return fold
    ? <Disclosure label={fold.label} open={fold.open}>{list}</Disclosure>
    : <div className={styles.rowsBlock}>{list}</div>
}

// `title`, `description` and the `text` of a `rowItems` line may carry time tokens ({ago:<ISO>}…, components/TimeText/withTimeTokens), written
// in the browser in the viewer's zone. Text without one is passed through as the same string.
/**
 * The buttons drawn inside the alert, at its end: each `actions` entry names a widget in
 * resourcesRefs. One the caller may not use is absent from the refs and draws nothing; with none
 * left there is no slot at all.
 */
const actionsSlot = (actions: AlertWidgetData['actions'], resourcesRefs: WidgetProps<AlertWidgetData>['resourcesRefs'], uid: string): ReactNode => {
  const buttons = (actions ?? []).flatMap(({ resourceRefId }, index) => {
    const endpoint = getEndpointUrl(resourceRefId, resourcesRefs)
    return endpoint ? [<WidgetRenderer key={`${uid}-action-${index}`} widgetEndpoint={endpoint} />] : []
  })
  return buttons.length > 0 ? <span className={styles.actions}>{buttons}</span> : undefined
}

/**
 * The title's text as ONE element. The title is a row with a gap between the text and the tag; a title with a time token is several
 * pieces, and each piece would be an item of that row, with a gap inside the sentence. Text without one is one piece already.
 */
const TitleText = ({ title }: { title: AlertWidgetData['title'] }) => {
  const text = withTimeTokens(title)
  return typeof text === 'string' ? text : <span>{text}</span>
}

interface CompactArgs {
  action: ReactNode
  description: ReactNode
  details: AlertWidgetData['details']
  detailsItems: AlertWidgetData['detailsItems']
  hasRows: boolean
  rest: Omit<AlertWidgetData, 'actions' | 'compact' | 'description' | 'details' | 'detailsItems' | 'detailsLabel' | 'rowItems' | 'rows' | 'rowsFold' | 'rowsMonospace' | 'tag'>
  rows: RowLine[] | undefined
  rowsFold: AlertWidgetData['rowsFold']
  rowsMonospace: AlertWidgetData['rowsMonospace']
  tag: AlertWidgetData['tag']
  uid: string
  widgetData: AlertWidgetData
  withActions: string
}

/**
 * The compact alert. The title and the description sit in ONE wrapping row inside the title slot. Each part carries a
 * leading dot, and the row is shifted left by the dot's width inside a clipping box, so the part that starts a line has
 * its dot clipped away: after the title the description is introduced by a dot, and under it it is not.
 */
const compactAlert = ({ action, description, details, detailsItems, hasRows, rest, rows, rowsFold, rowsMonospace, tag, uid, widgetData, withActions }: CompactArgs) => {
  const below = hasRows || details || detailsItems?.length
    ? (
      <div className={styles.compactBelow}>
        {hasRows && <Rows fold={rowsFold} mono={rowsMonospace} rows={rows ?? []} />}
        {details && <Details text={details} />}
        {detailsItems?.length ? <DetailsList items={detailsItems} label={widgetData.detailsLabel} /> : null}
      </div>
    )
    : undefined
  // ONE slot: with a description antd draws its tall alert (a larger icon, more padding), so what sits under the line (rows,
  // a fold, details) goes inside the title slot, under the row, and the box stays the compact one.
  const title = (
    <>
      <span className={styles.compactClip}>
        <span className={styles.compactRow}>
          <span className={styles.compactTitle}>
            <TitleText title={rest.title} />
            {tag && <Tag className={styles.tag} style={getTagStyle(paintedType(widgetData))}>{tag}</Tag>}
          </span>
          {description && <span className={styles.compactDescription}>{description}</span>}
        </span>
      </span>
      {below}
    </>
  )
  return <AntdAlert key={uid} {...rest} action={action} className={action ? `${styles.compact} ${withActions}` : styles.compact} title={title} />
}

const AlertBox = ({ below, resourcesRefs, uid, widgetData }: WidgetProps<AlertWidgetData> & { below: boolean }) => {
  const { actions: actionRefs, actionsPlacement: _placement, compact, description: rawDescription, details, detailsItems, detailsLabel, rowItems, rows: plainRows, rowsFold, rowsMonospace, tag, ...rest } = widgetData
  // `rows` and `rowItems` are one list: the keyed lines (already in the viewer's language) follow the plain ones. A keyed line is a
  // sentence, so its time tokens are written as in the description; a plain line can be raw output and is shown as it is.
  const rows: RowLine[] | undefined = rowItems?.length
    ? [...(plainRows ?? []).map((text) => ({ text })), ...rowItems.map(({ href, text }) => ({ href, text: withTimeTokens(text) }))]
    : plainRows?.map((text) => ({ text }))
  const action = actionsSlot(actionRefs, resourcesRefs, uid)
  const withActions = below ? `${styles.withActions} ${styles.actionsBelow}` : styles.withActions
  const description = withTimeTokens(rawDescription)
  const hasRows = rows !== undefined && rows.length > 0

  // `compact`: the title and the description are ONE line of text in the title slot (so antd draws the small, one-line
  // alert: tighter padding, smaller icon) and the description follows the title after a dot when it fits, or sits under
  // it when it does not. What is under the description (rows, details) stays in the description slot.
  if (compact) { return compactAlert({ action, description, details, detailsItems, hasRows, rest, rows, rowsFold, rowsMonospace, tag, uid, widgetData, withActions }) }

  // None of the optional fields set: antd's Alert exactly as before, with nothing wrapped around
  // title or description.
  if (!tag && !details && !hasRows && !detailsItems?.length) {
    return <AntdAlert className={action ? withActions : undefined} key={uid} {...rest} action={action} description={description} title={withTimeTokens(rest.title)} />
  }

  const title = tag
    ? (
      <span className={styles.title}>
        <TitleText title={rest.title} />
        <Tag className={styles.tag} style={getTagStyle(paintedType(widgetData))}>{tag}</Tag>
      </span>
    )
    : withTimeTokens(rest.title)

  const body = hasRows || details || detailsItems?.length
    ? (
      <>
        {/* An element, so the CSS `:not(:first-child)` gap below it sees the description (a bare text node is not a child). */}
        {description && <div>{description}</div>}
        {hasRows && <Rows fold={rowsFold} mono={rowsMonospace} rows={rows} />}
        {details && <Details text={details} />}
        {detailsItems?.length ? <DetailsList items={detailsItems} label={detailsLabel} /> : null}
      </>
    )
    : description

  return <AntdAlert className={action ? withActions : undefined} key={uid} {...rest} action={action} description={body} title={title} />
}

/**
 * Narrower than this (the alert's own container, not the screen), `actionsPlacement: auto` puts the buttons on their own row under
 * the text: beside it they left the description a word a line (a 376px column).
 */
export const ACTIONS_BELOW_WIDTH = 480

/** Whether the buttons go on their own row: `below` always, `end` never, `auto` (omitted) when the container is narrow. An unmeasured container (0) keeps them at the end. */
export const actionsBelow = (placement: AlertWidgetData['actionsPlacement'], width: number): boolean =>
  placement === 'below' || (placement !== 'end' && width > 0 && width < ACTIONS_BELOW_WIDTH)

const Alert = (props: WidgetProps<AlertWidgetData>) => {
  const { widgetData } = props
  const { ref, width } = useMeasuredWidth<HTMLDivElement>()
  const below = actionsBelow(widgetData.actionsPlacement, width)
  const drawn = <AlertBox {...props} below={below} />
  // The box is measured only where it has buttons; without them the alert is the markup it always was.
  return widgetData.actions?.length ? <div ref={ref}>{drawn}</div> : drawn
}

export default Alert
