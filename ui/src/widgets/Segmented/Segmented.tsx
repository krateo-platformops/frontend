import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Segmented as AntdSegmented } from 'antd'
import { useCallback, useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router'

import { TabDisabledNote, useDisabledOnTabs } from '../../components/TabDisabledNote'
import { useAddressParams } from '../../hooks/useAddressParams'
import type { WidgetProps } from '../../types/Widget'

import styles from './Segmented.module.css'
import type { Segmented as WidgetType } from './Segmented.type'

export type SegmentedWidgetData = WidgetType['spec']['widgetData']
type SegmentedOption = SegmentedWidgetData['options'][number]

/** An option's label: its text, or for an icon-only segment the icon, named by its tooltip. */
const labelOf = ({ icon, label, tooltip, value }: SegmentedOption) => {
  const text = label ?? value
  if (!icon) { return text }
  const glyph = <FontAwesomeIcon fixedWidth icon={icon as IconProp} />
  return text
    ? <>{glyph} {text}</>
    : <span aria-label={tooltip ?? value} role='img'>{glyph}</span>
}

/**
 * antd `Segmented` bound to URL state (NOT a Form control), for a choice that switches the VIEW
 * of a page: a range, a layout, a scope.
 *
 * The choice lives in `?<queryParam>=`, the URL→extras channel the URL-bound Select and RangePicker
 * use, so a data source reads it server-side, a link names it, and back/forward move through it.
 * Every other param on the URL is kept. The default choice is the URL WITHOUT the param: choosing
 * it removes the param, so the page's plain address stays its default.
 *
 * A value on the URL that no option names selects no segment: the page is showing something the
 * control cannot say, and highlighting the default instead would claim the wrong one.
 *
 * For a choice that is a form field, Radio with `optionType: button` draws the same control.
 */
const Segmented = ({ uid, widgetData }: WidgetProps<SegmentedWidgetData>) => {
  const { ariaLabel, block, defaultValue, disabledOnTabs, disabledOnTabsReason, options: given, queryParam, shape, size, vertical } = widgetData
  // Off while the open tab is a listed one (client-side, from the page's Tabs: no request), with the reason beside it.
  const offOnTab = useDisabledOnTabs(disabledOnTabs)
  const disabled = widgetData.disabled || offOnTab
  // The schema requires the list, which a CR can still leave out: no options draws no segments.
  const options: SegmentedOption[] = given ?? []
  const [searchParams] = useSearchParams()
  const writeParams = useAddressParams()

  const fallback = defaultValue ?? options[0]?.value
  const value = searchParams.get(queryParam) ?? fallback

  // A row of segments wider than its container scrolls inside its own box, and the chosen segment is brought into view in it (the box's own
  // scroll, never the page's: scrollIntoView would also move every scrolling ancestor).
  const box = useRef<HTMLDivElement>(null)
  const bringChosenIntoView = useCallback(() => {
    const selected = box.current?.querySelector<HTMLElement>('.ant-segmented-item-selected')
    if (!box.current || !selected) { return }
    const outer = box.current.getBoundingClientRect()
    const inner = selected.getBoundingClientRect()
    if (inner.left < outer.left) {
      box.current.scrollLeft += inner.left - outer.left
    } else if (inner.right > outer.right) {
      box.current.scrollLeft += inner.right - outer.right
    }
  }, [])
  useEffect(() => {
    bringChosenIntoView()
    // The labels change width when the page's font arrives after the first draw: the chosen segment is brought into view again then.
    const track = box.current?.firstElementChild
    if (!track || typeof ResizeObserver === 'undefined') { return undefined }
    const watcher = new ResizeObserver(bringChosenIntoView)
    watcher.observe(track)
    return () => { watcher.disconnect() }
  }, [bringChosenIntoView, value, options.length])

  const onChange = (next: string) => {
    writeParams((prev) => {
      const params = new URLSearchParams(prev)
      if (next === fallback) {
        params.delete(queryParam)
      } else {
        params.set(queryParam, next)
      }
      return params
    })
  }

  return (
    <TabDisabledNote off={offOnTab} reason={disabledOnTabsReason}>
      <div className={block ? `${styles.scroll} ${styles.scrollBlock}` : styles.scroll} ref={box}>
        <AntdSegmented<string>
          aria-label={ariaLabel}
          block={block}
          className={block ? styles.wide : styles.fit}
          disabled={disabled}
          key={uid}
          onChange={onChange}
          options={options.map((option) => ({
            disabled: option.disabled,
            label: labelOf(option),
            tooltip: option.tooltip,
            value: option.value,
          }))}
          shape={shape}
          size={size}
          value={value}
          vertical={vertical}
        />
      </div>
    </TabDisabledNote>
  )
}

export default Segmented
