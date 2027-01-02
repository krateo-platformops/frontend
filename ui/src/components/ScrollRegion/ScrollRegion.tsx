import { type HTMLAttributes, useCallback, useEffect, useLayoutEffect, useState } from 'react'

import styles from './ScrollRegion.module.css'

interface Props extends HTMLAttributes<HTMLElement> {
  /** The element drawn: the scroll container itself, so its own class carries the `overflow`. */
  as?: 'div' | 'pre'
  /** What is in it, for a screen reader: a file's path, a field's label. Said only while it scrolls. */
  label: string
}

/**
 * A BLOCK OF TEXT THAT MAY SCROLL, reachable by keyboard when it does (WCAG 2.1.1).
 *
 * A code block with nothing focusable inside cannot be scrolled without a mouse. While its content is
 * larger than its box, this makes the box a tab stop (the arrow keys then scroll it) and a region named
 * by `label`. While everything fits it is a plain element: no tab stop, no landmark, because a stop where
 * nothing can be done only makes the way to the next control longer.
 */
const ScrollRegion = ({ as: Tag = 'div', children, className, label, ...rest }: Props) => {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [scrolls, setScrolls] = useState(false)
  const measure = useCallback(() => {
    if (element) { setScrolls(element.scrollHeight > element.clientHeight + 1 || element.scrollWidth > element.clientWidth + 1) }
  }, [element])

  // The content changed with this render…
  useLayoutEffect(measure)
  // …or the box did (a window, a drawer, a panel that opens), or its content by itself.
  useEffect(() => {
    if (!element || typeof ResizeObserver === 'undefined') { return undefined }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    for (const child of element.children) { observer.observe(child) }
    return () => { observer.disconnect() }
  }, [element, measure])

  return (
    <Tag
      {...rest}
      className={[scrolls ? styles.region : '', className].filter(Boolean).join(' ') || undefined}
      ref={setElement}
      {...(scrolls ? { 'aria-label': label, role: 'region', tabIndex: 0 } : {})}
    >
      {children}
    </Tag>
  )
}

export default ScrollRegion
