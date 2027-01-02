import { Tabs, type TabsProps } from 'antd'
import { useEffect, useId } from 'react'

/**
 * antd's Tabs, for every tab bar of the portal: the same props and the same look, with the overflow button
 * out of the tablist's way.
 *
 * The overflow button. When the tabs outgrow the bar (six of them on a phone), antd draws a "…" button INSIDE
 * the `role=tablist` element. A tablist may own only tabs, so axe reports `aria-required-children` (critical)
 * on every page with overflowing tabs, and a screen-reader user meets a button where the pattern allows none.
 * antd has no prop for its attributes. The button is redundant for everyone it would be announced to: the
 * arrow keys already move through, and scroll into view, every tab, so it is taken out of the accessibility
 * tree and the Tab order. A pointer still opens it. `id` is the one hook rc-tabs gives: it names the button
 * `<id>-more`, so the id is this component's own.
 *
 * UPSTREAM LIMITATION: antd 6.6 / @rc-component/tabs 1.12 render the button inside the tablist and expose no prop
 * for its attributes. Replace this effect when they do (tracked in the frontend repo). TabBar.test.tsx fails if an
 * upgrade stops rendering a button under that id, so the patch cannot be silently undone, and if a file draws
 * antd's Tabs directly.
 */
const TabBar = (props: Omit<TabsProps, 'id'>) => {
  const id = useId()
  useEffect(() => {
    const more = document.getElementById(`${id}-more`)
    more?.setAttribute('aria-hidden', 'true')
    more?.setAttribute('tabindex', '-1')
  })
  return <Tabs {...props} id={id} />
}

export default TabBar
