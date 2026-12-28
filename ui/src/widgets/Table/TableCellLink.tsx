import type { MouseEvent, ReactNode } from 'react'

import { isExternalUrl, isInAppRoute } from '../../utils/navigation'

import styles from './Table.module.css'

/**
 * A cell's `href`: the cell's own content as a real link, so a component's name opens its page and the row's
 * other cells stay plain.
 *
 * The same rules as a `navigate` action. An in-app route (one leading `/`) goes through the router; an
 * http(s) URL opens in a new tab with `noopener noreferrer`. Any other value (`javascript:`, `data:`,
 * `//host`) is not a link: the content is drawn as it was, so a value from the data can never run script
 * or leave the app by a path the author did not name.
 *
 * It is an ordinary anchor, so the browser's own link behaviour holds: a tab stop, Enter follows it, the
 * context menu and a middle click open it in a new tab, and a screen reader says "link". A plain left
 * click goes through the router and does not reach the row (a row that navigates by `rowNavigateTo`).
 */
const TableCellLink = ({ children, go, href }: { children: ReactNode; go: (path: string) => void; href: string | undefined }) => {
  const target = (href ?? '').trim()
  const external = isExternalUrl(target)
  if (target === '' || (!external && !isInAppRoute(target))) { return <>{children}</> }

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.stopPropagation()
    if (external || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return }
    event.preventDefault()
    go(target)
  }

  return (
    <a
      className={styles.cellLink}
      href={target}
      onClick={onClick}
      // Enter on the link follows the link, never the row beneath it.
      onKeyDown={(event) => { event.stopPropagation() }}
      {...(external ? { rel: 'noopener noreferrer', target: '_blank' } : {})}
    >
      {children}
    </a>
  )
}

export default TableCellLink
