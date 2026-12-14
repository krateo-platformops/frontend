import { Typography } from 'antd'

import { isExternalUrl, isInAppRoute } from '../../utils/navigation'

import styles from './ListView.module.css'

/**
 * `itemTemplate.linkText` / `linkTo`: a link at a row's right-hand end that goes to a place of its own.
 * An ordinary anchor above the row's cover link (ListView.module.css), so it is its own tab stop and a
 * click on it never reaches the row. An in-app route goes through the router; an http(s) URL opens in a
 * new tab with `noopener noreferrer`. Any other scheme (`javascript:`, `data:`) is not a link: the words
 * are drawn as text, so a value from the data can never run script.
 */
const RowSideLink = ({ go, link }: { go: (path: string) => void; link: { text: string; to: string } }) => {
  const external = isExternalUrl(link.to)
  if (!external && !isInAppRoute(link.to)) { return <Typography.Text type='secondary'>{link.text}</Typography.Text> }
  return (
    <a
      className={styles.sideLink}
      href={link.to}
      onClick={(event) => {
        event.stopPropagation()
        if (external || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return }
        event.preventDefault()
        go(link.to)
      }}
      {...(external ? { rel: 'noopener noreferrer', target: '_blank' } : {})}
    >
      {link.text}
    </a>
  )
}

export default RowSideLink
