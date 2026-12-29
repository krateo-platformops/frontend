import { Typography } from 'antd'
import type { ComponentProps } from 'react'
import { useId } from 'react'

import { t, useLocale, useTranslation } from '../../i18n'
import { formatCount } from '../../utils/numberSeparators'

import { listGroups, type ListGroupSpec } from './listGroups'
import { ListView } from './ListView'
import styles from './ListView.module.css'

export interface GroupBy extends ListGroupSpec {
  headingLevel?: 2 | 3 | 4 | 5
  otherLabel?: string
  showCount?: boolean
}

type ListViewProps = ComponentProps<typeof ListView>

/**
 * A List whose items stand in groups (`groupBy`): one section per group, named by its heading, each
 * holding a list of its own drawn by ListView, so every row variant, the grid, the pager and the row
 * actions behave in a group as in a list. The heading is a real heading (a screen reader's list of
 * headings walks the groups) and the section is named by it; the count beside it is text, read with it
 * ("Failed 3"). The `header` heads the first group's list and the `footer` ends the last one's.
 *
 * With no items at all there are no groups: one ListView draws the list's one empty state (or nothing,
 * with `hideWhenEmpty`), as without `groupBy`.
 */
export const GroupedListView = ({ footer, footerNavigateTo, groupBy, header, items, loading, rowKey, ...rest }: ListViewProps & { groupBy: GroupBy }) => {
  useTranslation()
  const locale = useLocale()
  const baseId = useId()
  if (loading || !items.length) {
    return <ListView footer={footer} footerNavigateTo={footerNavigateTo} header={header} items={items} loading={loading} rowKey={rowKey} {...rest} />
  }
  const groups = listGroups(items, groupBy)
  const level = groupBy.headingLevel ?? 3
  return (
    <div className={styles.groups}>
      {groups.map((group, index) => {
        const headingId = `${baseId}-group-${index}`
        const last = index === groups.length - 1
        return (
          <section aria-labelledby={headingId} className={styles.group} key={group.value ?? '\u0000other'}>
            <Typography.Title className={styles.groupHeading} id={headingId} level={level}>
              {group.label ?? (groupBy.otherLabel || t('app.widgets.list.group-other'))}
              {groupBy.showCount === false ? null : <span className={styles.groupCount}>{formatCount(group.items.length, locale)}</span>}
            </Typography.Title>
            <ListView
              footer={last ? footer : undefined}
              footerNavigateTo={last ? footerNavigateTo : undefined}
              header={index === 0 ? header : undefined}
              items={group.items}
              rowKey={`${rowKey}-${group.value ?? 'other'}`}
              {...rest}
            />
          </section>
        )
      })}
    </div>
  )
}
