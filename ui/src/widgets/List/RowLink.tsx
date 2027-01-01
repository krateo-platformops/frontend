import type { ReactNode } from 'react'

import { isExternalUrl } from '../../utils/navigation'

import styles from './ListView.module.css'

/**
 * The way into a row that navigates: a real link.
 *
 * A row used to be the control: `role="button"` and a tab stop on the `<li>` itself. A list item
 * may not take a role (axe `aria-allowed-role`), and once it does it is no longer a `listitem`, so
 * its `<ul>` holds a non-`<li>` child (axe `list`); a card tile that carries action buttons was a
 * button around buttons (axe `nested-interactive`). The row stays a plain `<li>` / card, and its
 * title is a link whose `::after` covers the whole row (the stretched-link pattern, ListView.module.css
 * `.rowLink`): the whole row is still the click target, and the keyboard, a screen reader and
 * "open in new tab" meet an ordinary link. Controls inside the row (the kebab, a card's buttons) sit
 * above the cover and keep their own click and key.
 *
 * A plain left click goes through the router (or opens an external URL in a new tab, as everywhere
 * else); a modified click or middle click is left to the browser, which is what an `href` is for.
 * A row with NO destination renders no link, so it is not a tab stop that does nothing. A row with a
 * destination but no title of its own gets a link with no visible text that covers the row (`.rowCover`),
 * named by the next text the row has (ListView's `cover`).
 */
export const RowLink = ({ children, className, go, label, to }: { children?: ReactNode; className?: string; go: (path: string) => void; label?: string; to: string }) => {
  const external = isExternalUrl(to)
  return (
    <a
      aria-label={label}
      className={className ? `${styles.rowLink} ${className}` : styles.rowLink}
      href={to}
      onClick={(event) => {
        if (external || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return }
        event.preventDefault()
        go(to)
      }}
      {...(external ? { rel: 'noopener noreferrer', target: '_blank' } : {})}
    >
      {children}
    </a>
  )
}
