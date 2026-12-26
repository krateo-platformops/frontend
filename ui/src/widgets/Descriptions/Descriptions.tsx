import { Descriptions as AntdDescriptions, Flex, Tag, Typography } from 'antd'
import { useCallback, useLayoutEffect, useRef, useState, type ReactNode, type CSSProperties } from 'react'

import { DataLink } from '../../components/AppLink/AppLink'
import TimeText from '../../components/TimeText'
import { withTimeTokens } from '../../components/TimeText/withTimeTokens'
import { useMeasuredWidth } from '../../hooks/useMeasuredWidth'
import { getTagStyle } from '../../theme/palette'
import type { WidgetProps } from '../../types/Widget'

import styles from './Descriptions.module.css'
import type { Descriptions as WidgetType } from './Descriptions.type'
import LinesValue from './LinesValue'

export type DescriptionsWidgetData = WidgetType['spec']['widgetData']

type Item = DescriptionsWidgetData['items'][number]

/** A value's pieces as one node: text stays the string it was, and several nodes (text, <time>, text) go in one inline span. */
const oneNode = (node: ReactNode): ReactNode => (typeof node === 'string' || node === undefined ? node : <span>{node}</span>)

/**
 * An item's value: in its time form when the item has a `format` (utils/dateFormat, full date on hover
 * and focus), its time tokens written as times when it has none, and a link when it has an `href` (components/AppLink: in-app via the router).
 */
const valueOf = ({ format, href, value }: Pick<Item, 'format' | 'href' | 'value'>) => {
  // With no `format`, a time token inside the text ({moment:<ISO>}, {ago:…}, as Paragraph and Alert read them) is written as the
  // time, in the viewer's language; text without one is the string it was. A sentence with a token is several nodes (text, <time>,
  // text), and antd lays a cell's children out as flex items, so they go in ONE inline span: they flow as the sentence they are.
  const text = format ? <TimeText form={format} value={value} /> : oneNode(withTimeTokens(value))
  return href ? <DataLink href={href}>{text}</DataLink> : text
}

type Shown = Pick<Item, 'foldAfter' | 'format' | 'href' | 'lines' | 'note' | 'tagColor' | 'tags' | 'value' | 'valueStyle'>

/**
 * What an item shows. `lines` replaces `value` when present (a list of lines, folded past `foldAfter`);
 * `note` goes muted under the whole value. An item with neither is exactly what it was: `valueOf`.
 */
const contentOf = ({ foldAfter, format, href, lines, note, tagColor, tags, value }: Shown) => {
  if (!lines && !note && !tags) { return valueOf({ format, href, value }) }
  // One block: antd lays a cell's children out in a row, and a list, its toggle and a note stack.
  return (
    <div className={styles.content}>
      {tags ? <Flex gap='small' wrap>{tags.map((tag, index) => <Tag key={index} style={tagColor ? getTagStyle(tagColor) : undefined}>{withTimeTokens(tag)}</Tag>)}</Flex> : null}
      {lines ? <LinesValue foldAfter={foldAfter} lines={lines} /> : (!tags && valueOf({ format, href, value }))}
      {note ? <Typography.Text className={styles.itemNote} type='secondary'>{note}</Typography.Text> : null}
    </div>
  )
}

/** The form variant's value box: monospace, or the body font for an item whose `valueStyle` is `text`. */
const valueClass = ({ valueStyle }: Pick<Shown, 'valueStyle'>): string =>
  (valueStyle === 'text' ? `${styles.fieldValue} ${styles.fieldValueText}` : styles.fieldValue)

/** `labelLayout: inline`: the label column never takes more than this share of the container (the CSS caps it the same, `fit-content(40%)`). */
const INLINE_LABEL_SHARE = 0.4

/** `labelLayout: inline`: the least width the value beside the labels must keep. */
const INLINE_MIN_VALUE_WIDTH = 160

/** `labelLayout: inline`: the gap between the label column and the value (`--spacing-md`). */
const INLINE_GAP = 16

/**
 * Whether labels beside their values fit a container: the label column (the widest label's natural width, capped at 40% of
 * the container) plus the gap plus a value at least 160px wide. A label width of 0 is "not measured yet": it counts as no label.
 */
export const inlineFits = (containerWidth: number, labelWidth: number): boolean => {
  const column = Math.min(labelWidth, containerWidth * INLINE_LABEL_SHARE)
  return column + INLINE_GAP + INLINE_MIN_VALUE_WIDTH <= containerWidth
}

/** The widest label's natural text width, whatever the layout it sits in (a Range measures the text, not the box). 0 where there is no Range layout (jsdom). */
const widestLabel = (root: HTMLElement): number => {
  let widest = 0
  root.querySelectorAll('[class*="fieldLabel"]').forEach((label) => {
    const range = document.createRange()
    range.selectNodeContents(label)
    widest = Math.max(widest, Math.ceil(range.getBoundingClientRect?.().width ?? 0))
  })
  return widest
}

/** The least width a column needs to hold a label beside its value without breaking words. */
const MIN_COLUMN_WIDTH = 240

/**
 * `column` is the most columns the widget may have. It uses fewer when ITS OWN container is too narrow for them, down
 * to one: the container's width, not the screen's, because the widget also sits in cards and drawers. Until the
 * container has been measured (the first paint) it keeps `column`, so a wide container renders as it always did.
 */
export const columnsFor = (column: number | undefined, width: number): number | undefined => {
  if (!column || column <= 1 || width <= 0) { return column }
  return Math.max(1, Math.min(column, Math.floor(width / MIN_COLUMN_WIDTH)))
}

const Descriptions = ({ uid, widgetData }: WidgetProps<DescriptionsWidgetData>) => {
  const { bordered, column, items = [], labelColumn, labelLayout, size, title, variant } = widgetData
  const { ref: measure, width } = useMeasuredWidth<HTMLDivElement>()
  const rootRef = useRef<HTMLDivElement | null>(null)
  const measured = useCallback((node: HTMLDivElement | null) => {
    rootRef.current = node
    measure(node)
  }, [measure])
  const [labelWidth, setLabelWidth] = useState(0)
  const inlineLabels = variant === 'form' && labelLayout === 'inline'
  useLayoutEffect(() => {
    if (!inlineLabels || !rootRef.current) { return }
    setLabelWidth(widestLabel(rootRef.current))
  }, [inlineLabels, items, width])

  // `variant: form` — render a read-only mirror of the create Form's property layout: each item is
  // a connector-rail field (bold label above a mono value), grouped into SECTIONS by `item.section`
  // (a nested object's top-level key becomes its own labelled section; the ungrouped top section has
  // no header). Sections + items keep their first-seen (document) order.
  if (variant === 'form') {
    const order: string[] = []
    const groups: Record<string, (Shown & Pick<Item, 'label' | 'span'>)[]> = {}
    items.forEach((item) => {
      const section = item.section ?? ''
      if (!groups[section]) {
        groups[section] = []
        order.push(section)
      }
      groups[section].push({ foldAfter: item.foldAfter, format: item.format, href: item.href, label: item.label, lines: item.lines, note: item.note, span: item.span, tagColor: item.tagColor, tags: item.tags, value: item.value, valueStyle: item.valueStyle })
    })
    // The ungrouped top section ('') always leads (mirrors the Form's "Top-level values" first),
    // then the named sections in first-seen order.
    const ordered = order.includes('') ? ['', ...order.filter((section) => section !== '')] : order

    // `column` is the most columns, as for the default variant. With one the fields keep their connector rail, one under
    // another. With more they sit side by side as a grid of fields, label above value, and the rail goes: a rail joins
    // fields one under another, and means nothing between neighbours.
    const columns = columnsFor(column, width) ?? 1
    const grid = columns > 1
    // `labelLayout: inline`: label and value on one row, labels in one aligned column (one column of fields, a container wide enough).
    const inline = labelLayout === 'inline' && !grid && width > 0 && inlineFits(width, labelWidth)

    return (
      <div className={styles.formView} key={uid} ref={measured}>
        {title ? <div className={styles.formTitle}>{title}</div> : null}
        {ordered.map((section) => (
          <section
            className={[styles.section, grid ? styles.sectionGrid : '', inline ? styles.sectionInline : ''].filter(Boolean).join(' ')}
            key={section || '__top'}
            style={grid ? { '--description-columns': columns } as CSSProperties : undefined}
          >
            {section ? <div className={styles.sectionTitle}>{section}</div> : null}
            {(groups[section] ?? []).map((property, index) => (
              <div className={grid ? `${styles.field} ${styles.fieldGrid}` : styles.field} key={`${section}-${index}`} style={grid && (property.span ?? 1) > 1 ? { gridColumn: `span ${Math.min(property.span ?? 1, columns)}` } : undefined}>
                <span className={styles.fieldLabel}>{property.label}</span>
                {property.lines
                  // A list is block content: a <div>, since a <ul> is not valid inside a <span>.
                  ? <div className={valueClass(property)}>{contentOf(property)}</div>
                  : <span className={valueClass(property)}>{property.value || property.tags ? contentOf(property) : '—'}</span>}
              </div>
            ))}
          </section>
        ))}
      </div>
    )
  }

  return (
    <div className={labelColumn && !bordered ? styles.labelColumn : undefined} ref={measured}>
      <AntdDescriptions
        bordered={bordered || labelColumn}
        column={columnsFor(column, width)}
        items={items.map(({ foldAfter, format, href, label, lines, note, span, tagColor, tags, value }, index) => ({
          children: contentOf({ foldAfter, format, href, lines, note, tagColor, tags, value }),
          key: String(index),
          label,
          span,
        }))}
        key={uid}
        size={size}
        title={title}
      />
    </div>
  )
}

export default Descriptions
