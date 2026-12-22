import type { TabsProps } from 'antd'
import { Tabs as AntdTabs } from 'antd'
import { useContext, useEffect, useId, useMemo } from 'react'

import RefChild from '../../components/RefChild'
import { WidgetEmpty } from '../../components/WidgetStates'
import { InsideTabs, publishOpenTab } from '../../context/openTab'
import { useTranslation } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'

import styles from './Tabs.module.css'
import type { Tabs as WidgetType } from './Tabs.type'

export type TabsWidgetData = WidgetType['spec']['widgetData']

/** What a `?tab=` can name a tab by, lower-cased: its stable key, its label (as the viewer reads it) and its resource. */
const namesOf = ({ key, label, resourceRefId }: TabsWidgetData['items'][number]): string[] =>
  [key, label, resourceRefId].map((name) => (name ?? '').trim().toLowerCase()).filter(Boolean)

const Tabs = ({ deniedRefIds, failedRefs, resourcesRefs, uid, widgetData }: WidgetProps<TabsWidgetData>) => {
  const { t } = useTranslation()
  const inside = useContext(InsideTabs)
  const { centered, items = [], size, tabPlacement, type } = widgetData

  const tabItems = useMemo(() => {
    return items.reduce<NonNullable<TabsProps['items']>>((acc, { label, resourceRefId, title }, index) => {
      acc.push({
        children: (
          <div className={styles.container}>
            {title && <div className={styles.title}>{title}</div>}
            {/* X4: Tabs was the ONLY container that told the author what was wrong, so its
                behaviour became the contract. It now uses the shared component rather than its own
                copy — `label='tab'` reproduces the previous strings byte-for-byte. */}
            <RefChild
              deniedRefIds={deniedRefIds} failedRefs={failedRefs}
              label={t('app.widgets.noun.tab')}
              resourceRefId={resourceRefId}
              resourcesRefs={resourcesRefs}
            />
          </div>
        ),
        key: `${uid}-${index}`,
        label,
      })

      return acc
    }, [])
  }, [deniedRefIds, failedRefs, items, resourcesRefs, t, uid])

  // Deep-linkable active tab: a `?tab=<name>` query param selects the initial tab (matched by the
  // tab's `key`, its label or its resourceRefId, case-insensitive: only the key is the same in every language). Lets hand-offs open a specific tab — e.g. the Observability page's
  // service-log drill-down navigates to `/observability?svc=…&tab=Telemetry` so it lands on the
  // logs instead of the default first tab. Uncontrolled (defaultActiveKey), so the user can still
  // switch freely; when the param is absent or matches no label, antd falls back to the first tab
  // (no behaviour change otherwise).
  const defaultActiveKey = useMemo(() => {
    if (typeof window === 'undefined') { return undefined }
    const param = new URLSearchParams(window.location.search).get('tab')
    const requested = param?.trim().toLowerCase()
    if (!requested) { return undefined }
    const index = items.findIndex((item) => namesOf(item).includes(requested))
    return index >= 0 ? `${uid}-${index}` : undefined
  }, [items, uid])

  // ...and keeps the address in step: choosing a tab REPLACES `?tab=<label>` in the current entry
  // (no new history entry, so Back still leaves the page), so the address always names the open
  // tab, a copied link reopens it, and a same-page navigation keeps it (utils/navigation
  // PAGE_STATE_PARAMS: the /observability range chips no longer jump back to the first tab).
  // `history.replaceState` with the current state, as context/pageFragment does: the router is not
  // asked to navigate, so no widget re-renders or refetches, and `tab` is page state that widget
  // queries leave out (useWidgetQuery buildExtrasParam).
  const keepTabInAddress = (key: string) => {
    if (typeof window === 'undefined') { return }
    const index = tabItems.findIndex((item) => item.key === key)
    const named = items[index]
    // The controls above the tabs hear which one is open (context/openTab), with no request made.
    if (!inside) { publishOpenTab(uid, named ? namesOf(named) : null) }
    // The tab's stable key when it has one: the address then reads the same in every language.
    const name = (named?.key ?? '').trim() || (named?.label ?? '').trim()
    if (!name) { return }
    const url = new URL(window.location.href)
    if (url.searchParams.get('tab') === name) { return }
    url.searchParams.set('tab', name)
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }

  /*
   * The overflow button. When the tabs outgrow the bar (six of them on a phone), antd draws a "…" button INSIDE
   * the `role=tablist` element. A tablist may own only tabs, so axe reports `aria-required-children` (critical)
   * on every page with overflowing tabs, and a screen-reader user meets a button where the pattern allows none.
   * antd has no prop for its attributes. The button is redundant for everyone it would be announced to: the
   * arrow keys already move through, and scroll into view, every tab, so it is taken out of the accessibility
   * tree and the Tab order. A pointer still opens it. `id` is the one hook rc-tabs gives: it names the button
   * `<id>-more`.
   *
   * UPSTREAM LIMITATION: antd 6.6 / @rc-component/tabs 1.12 render the button inside the tablist and expose no prop
   * for its attributes. Replace this effect when they do (tracked in the frontend repo). Tabs.overflowButton.test.tsx
   * fails if an upgrade stops rendering a button under that id, so the patch cannot be silently undone.
   */
  const tabsId = useId()
  useEffect(() => {
    const more = document.getElementById(`${tabsId}-more`)
    more?.setAttribute('aria-hidden', 'true')
    more?.setAttribute('tabindex', '-1')
  })

  // The tab open at first: the one the address names, else the first. Cleared when the tabs go.
  const firstOpen = defaultActiveKey ? items[Number(defaultActiveKey.slice(defaultActiveKey.lastIndexOf('-') + 1))] : items[0]
  const firstNames = firstOpen ? namesOf(firstOpen).join('\u0000') : ''
  useEffect(() => {
    if (inside) { return undefined }
    publishOpenTab(uid, firstNames ? firstNames.split('\u0000') : null)
    return () => { publishOpenTab(uid, null) }
  }, [firstNames, inside, uid])

  if (!items.length) {
    return <WidgetEmpty description={t('app.widgets.tabs.none')} />
  }

  return <InsideTabs.Provider value><AntdTabs centered={centered} className={styles.tabs} defaultActiveKey={defaultActiveKey} id={tabsId} items={tabItems} key={uid} onChange={keepTabInAddress} size={size} tabPlacement={tabPlacement} type={type} /></InsideTabs.Provider>
}

export default Tabs
