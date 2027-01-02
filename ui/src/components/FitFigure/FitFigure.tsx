import { Tooltip } from 'antd'
import { Fragment, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { formatNumber } from '../../utils/numberSeparators'

import styles from './FitFigure.module.css'

/** The smallest a figure is drawn, as a share of the size the theme gives it: below this a number stops being read at a glance. */
export const FIT_FLOOR = 0.5

/** Px kept free beside a figure: a size the text only scales to within a pixel would still be cut by the box. */
const FIT_SLACK = 4

/**
 * The share of its size a figure of `natural` px is drawn at in `available` px: 1 while it fits, in proportion when it does not, never
 * below the floor. A width that was not measured (no layout, a hidden tile) leaves the size alone.
 */
export const fitScale = ({ available, floor = FIT_FLOOR, natural }: { available: number; floor?: number; natural: number }): number => {
  if (available <= 0 || natural <= 0 || natural <= available) { return 1 }
  return Math.max(floor, available / natural)
}

/** Where a long figure may break: after the mark that ends a group of thousands (never inside a group, never at a decimal mark that is not followed by exactly three digits). */
const GROUP_END = /(?<=\d)([.,’'\u00a0\u202f\u2009])(?=\d{3}(?!\d))/

/** The figure's text with a break opportunity after each thousands mark; the text itself is unchanged (a `<wbr>` is no character). */
export const withBreaks = (text: string): ReactNode[] => text.split(GROUP_END).map((part, index) => {
  // split() with a capture keeps the marks as the odd parts: a mark is followed by the break opportunity.
  if (index % 2 === 1) { return <Fragment key={index}>{part}<wbr /></Fragment> }
  return <Fragment key={index}>{part}</Fragment>
})

/** The share of the theme's size that is the size of a level-3 heading: the smallest a figure is drawn before it wraps. Undefined where the size cannot be read (no layout). */
const headingShare = (figure: HTMLElement, base: number): number | undefined => {
  const probe = document.createElement('span')
  probe.style.cssText = 'position:absolute;visibility:hidden;font-size:var(--krateo-text-h3)'
  figure.parentElement?.appendChild(probe)
  const heading = Number.parseFloat(getComputedStyle(probe).fontSize)
  probe.remove()
  return base > 0 && heading > 0 ? Math.min(1, heading / base) : undefined
}

const margins = (element: HTMLElement): number => {
  const style = getComputedStyle(element)
  return (Number.parseFloat(style.marginLeft) || 0) + (Number.parseFloat(style.marginRight) || 0)
}

/** A prefix or a suffix beside the figure takes its width and its margins out of the room. */
const outerWidth = (element: HTMLElement): number => element.getBoundingClientRect().width + margins(element)

/**
 * The room a tile gives its figure: the width of what holds the statistic, less that box's padding. The statistic's own box is not it: in a
 * tile it is as wide as its content (a long figure would measure itself against itself and always fit).
 */
const roomOf = (root: HTMLElement): number => {
  const holder = root.parentElement ?? root
  const style = getComputedStyle(holder)
  return holder.clientWidth - (Number.parseFloat(style.paddingLeft) || 0) - (Number.parseFloat(style.paddingRight) || 0)
}

/**
 * The text a tile fits, or undefined for a value that is left to its own widget (a text with a space, which wraps; a missing or empty value).
 * The FIT applies to every value that cannot wrap, so a ready-made string ("$12.345.678,90", "25,5k") is fitted too; the number FORMAT applies
 * only to a real number, or to a string that is one as written ("123456789"), never to any other string.
 */
export const figureText = (value: unknown, locale: string): string | undefined => {
  if (typeof value === 'number') { return Number.isFinite(value) ? String(formatNumber(value, locale)) : undefined }
  if (typeof value !== 'string' || value === '') { return undefined }
  // A percentage a server wrote with decimals ("99.9271 %"): its number in the viewer's format, the sign as it was written.
  const percent = /^(-?\d+\.\d+)( ?%)$/.exec(value)
  if (percent) { return `${String(formatNumber(Number(percent[1]), locale))}${percent[2].replace(' ', '\u00a0')}` }
  if (/\s/.test(value)) { return undefined }
  if (/^-?\d+(\.\d+)?$/.test(value) && String(Number(value)) === value) { return String(formatNumber(Number(value), locale)) }
  return value
}

/**
 * A figure in a tile (the Statistic widget, a stats strip's tile): the same function at every width. The type size follows the room the
 * tile gives the figure, down to `FIT_FLOOR`. What the floor still cannot fit is cut by the box, and then the whole figure is in a tooltip
 * that opens on hover, focus and tap (antd's Tooltip, as a greyed button gives its reason in); a figure that fits has nothing extra. It is measured
 * again when the tile is resized and when the web font arrives, as the first measure may be of the fallback font.
 */
const FitFigure = ({ text }: { text: string }) => {
  const ref = useRef<HTMLSpanElement>(null)
  const [cut, setCut] = useState(false)

  useLayoutEffect(() => {
    const figure = ref.current
    const root = figure?.closest<HTMLElement>('.ant-statistic')
    if (!figure || !root) { return undefined }
    let live = true
    // The figures of one list of tiles share one size (the smallest any of them needs), so a row does not look restless.
    const group = figure.closest<HTMLElement>('.ant-list') ?? undefined
    let measured = { natural: 0, room: 0 }
    const sharing = () => (group ? Array.from(group.querySelectorAll<HTMLElement>('[data-figure]')) : [figure])
    const apply = () => {
      const wants = sharing().map((one) => Number.parseFloat(one.dataset.want ?? '')).filter((want) => Number.isFinite(want))
      const scale = Math.min(1, ...wants)
      // Written on the element itself, so a re-measure never meets a size React thinks it has already set.
      figure.style.fontSize = scale < 1 ? `${scale}em` : ''
      // Below the floor the figure wraps, at a thousands mark and never inside a group; the box is as wide as the room, in px.
      if (measured.natural * scale > measured.room && measured.room > 0) {
        figure.dataset.wrap = ''
      } else {
        delete figure.dataset.wrap
      }
      figure.style.maxWidth = measured.room > 0 ? `${measured.room}px` : ''
      setCut(figure.scrollWidth > figure.clientWidth + 1)
    }
    const fit = () => {
      // Measured at the theme's size, then drawn at the share that fits: the room is the tile's, less its prefix and suffix.
      figure.style.fontSize = ''
      figure.style.maxWidth = ''
      delete figure.dataset.wrap
      const content = figure.closest<HTMLElement>('.ant-statistic-content')
      const own = figure.closest<HTMLElement>('.ant-statistic-content-value')
      const around = content ? Array.from(content.children).reduce((sum, child) => sum + (child === own ? margins(child as HTMLElement) : outerWidth(child as HTMLElement)), 0) : 0
      const room = roomOf(root) - around - FIT_SLACK
      const natural = figure.scrollWidth
      const floor = headingShare(figure, Number.parseFloat(getComputedStyle(figure).fontSize)) ?? FIT_FLOOR
      measured = { natural, room }
      figure.dataset.want = String(fitScale({ available: room, floor, natural }))
      group?.dispatchEvent(new CustomEvent('fitfigure'))
      apply()
    }
    fit()
    group?.addEventListener('fitfigure', apply)
    let stop = () => {
      live = false
      group?.removeEventListener('fitfigure', apply)
    }
    // A web font that arrives after the first measure changes every width, and nothing resizes the tile when it does.
    if (typeof document !== 'undefined' && 'fonts' in document) {
      const { fonts } = document
      void fonts.ready.then(() => {
        if (live) { fit() }
      })
      // A face that loads on first use (after `ready` has settled) finishes later still.
      const loaded = () => {
        if (live) { fit() }
      }
      fonts.addEventListener?.('loadingdone', loaded)
      const detach = stop
      stop = () => {
        detach()
        fonts.removeEventListener?.('loadingdone', loaded)
      }
    }
    if (typeof ResizeObserver === 'undefined') { return stop }
    const watch = new ResizeObserver(fit)
    watch.observe(root)
    if (root.parentElement) { watch.observe(root.parentElement) }
    return () => {
      stop()
      watch.disconnect()
    }
  }, [text])

  // One element whether cut or not (the measure holds on to it); only a cut figure is a tab stop with a tooltip.
  return (
    <Tooltip title={cut ? text : undefined} trigger={['hover', 'focus']}>
      <span className={styles.figure} data-figure ref={ref} tabIndex={cut ? 0 : undefined}>{withBreaks(text)}</span>
    </Tooltip>
  )
}

export default FitFigure
