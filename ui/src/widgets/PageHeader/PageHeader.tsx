import { Flex, Tooltip, Typography } from 'antd'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { useNavigate } from 'react-router'

import { CHILD_STATE_COLOR, CHILD_STATE_LABEL, describeChildHealth, usePageChildHealth } from '../../components/PageHealth'
import StatusPill from '../../components/StatusPill'
import { withTimeTokens } from '../../components/TimeText/withTimeTokens'
import WidgetRenderer from '../../components/WidgetRenderer'
import { t, useTranslation } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'
import { resolveLocalTokens } from '../../utils/localTokens'
import { navigateOrExternal } from '../../utils/navigation'
import { getEndpointUrl } from '../../utils/utils'

import HeaderProgress from './HeaderProgress'
import styles from './PageHeader.module.css'
import type { PageHeader as WidgetType } from './PageHeader.type'

export type PageHeaderWidgetData = NonNullable<WidgetType['spec']>['widgetData']

/**
 * The one page header.
 *
 * Every page needs the same thing — a title, sometimes a count, sometimes a status, sometimes a
 * subtitle, and the page's actions — and until now every page built it from a bespoke nest of
 * Flexes wrapping Paragraphs, Tags and Buttons. They diverged, visibly: five pages each named the
 * same concept differently (`…-titleline`, `…-title-line`, `…-title-stack`) and one reached for a
 * Row where the rest used a Flex. Nobody decided the headers should differ; there was nothing to
 * reuse, so each page built one.
 *
 * Several composition rules become structural here rather than remaining things an author has to
 * remember:
 *   - there is no eyebrow field, so a page cannot grow a redundant label above its title
 *   - there is no back-link field: the breadcrumb is the one way back
 *   - `counter` renders in brackets beside the title, on the title's own type step
 *   - the title, its counter and its tags share one baseline-centred row
 *   - actions are right-aligned in the same row, so a page cannot scatter them
 *
 * What it deliberately does NOT do: decide which action is primary. That lives on the Button CR,
 * because only the author knows which one a page is for. The layout affords exactly one.
 */
const PageHeader = ({ resourcesRefs, uid, widgetData }: WidgetProps<PageHeaderWidgetData>) => {
  useTranslation()
  const { counter, counterLabel, items, note, progress, subtitle, tags, title } = widgetData
  const navigate = useNavigate()

  /*
   * The page's composed children, rolled up worst-first.
   *
   * `tags` states what the page's SUBJECT says about itself — for a composition, its own `Ready`
   * condition, resolved server-side. That is a true fact and it stays exactly as authored. It is
   * just not the whole answer: a composition whose managed child is NotReady opened under a green
   * `Ready` pill, because the only status on the page was the parent's own.
   *
   * So this adds the missing half rather than rewriting the authored half — the parent's own
   * condition AND the worst thing among the resources it owns, side by side. Exception-only: when
   * every reported child is ready (or none was reported at all), `worst` is undefined and nothing
   * renders here, so a healthy page gains no chrome.
   */
  const childHealth = usePageChildHealth()
  const worstChild = childHealth.worst
  const childTooltip = describeChildHealth(childHealth)
  const childHref = worstChild?.href
  const openWorstChild = () => {
    if (childHref) { navigateOrExternal(navigate, childHref) }
  }

  // Resolve client-side tokens the same way Paragraph does. The chart emits `{localTimeOfDay}` and
  // `{displayName}` LITERALLY and expects the browser to substitute them — server-side they would
  // be wrong, because snowplow caches a no-apiRef widget's rendered output with `now` frozen and
  // the frontend no longer volunteers identity in `?extras=`.
  //
  // This is not defensive: the dashboard greeting shipped through this widget reading
  // "Good {localTimeOfDay}, {displayName}" on screen, because the migration assumed a PageHeader
  // title rendered down the same path a Paragraph's text did. It did not.
  const resolvedTitle = resolveLocalTokens(title)
  const resolvedSubtitle = resolveLocalTokens(subtitle)

  const actions = (items ?? []).map(({ resourceRefId }, index) => {
    const endpoint = getEndpointUrl(resourceRefId, resourcesRefs)
    if (!endpoint) {
      // Loud rather than silent: a header action that resolves to nothing simply vanishes, and an
      // author reading the page has no way to tell it was ever meant to be there.
      console.error(`PageHeader "${title}": action "${resourceRefId}" has no matching entry in resourcesRefs — it will not render.`)
      return null
    }
    return <WidgetRenderer key={`${uid}-action-${index}`} widgetEndpoint={endpoint} />
  }).filter(Boolean)

  return (
    <div className={styles.header} key={uid}>
      {/* P26: two columns. The text block (title line, subtitle under it) on the left; the actions on
          the right, one row, centred on the WHOLE block — between the title and the subtitle when
          there is one, level with the title when there is not. When the line is tight the text
          wraps first; only past that do the actions drop under it, still one row, still right. */}
      <Flex align='center' className={styles.top} gap='middle' justify='space-between' wrap>
        <div className={styles.text}>
          <Flex align='center' className={styles.titleLine} gap='small' wrap>
            <Typography.Title className={styles.title} level={1}>
              {resolvedTitle}
              {counter !== undefined && (
              // Beside the title and on its type step — a count is part of the title, not a
              // separate fact competing with it.
              //
              // `counterLabel` goes INSIDE the brackets rather than after them, because the noun
              // belongs to the number: "(23 blueprints)", not "(23) blueprints". The Statistic
              // widget spells the same idea `suffix`, following antd; this one pairs with
              // `counter`, which is not an antd name either.
                <span className={styles.counter}>({counter}{counterLabel ? ` ${counterLabel}` : ''})</span>
              )}
            </Typography.Title>

            {(tags ?? []).map(({ color, label }, index) => (
            // The SAME component the Tag widget draws, not a second pill that happens to agree.
            // Colour resolves through the shared palette, never an antd preset, and the leading
            // status dot comes with it — a header pill and the pill in the table under it must be
            // the same object, or the difference shows up as a 6px circle nobody can explain.
              <StatusPill color={color} key={`${uid}-tag-${index}`} label={label} />
            ))}

            {worstChild && (
            // The worst child, named. The muted word "resources" before the pill says whose state
            // this is (portal UX review: the `└─` connector that used to sit inside the pill read as
            // a second, unexplained icon); the pill itself stays one Kubernetes token, and the
            // tooltip says which resource and why. When the child row carried a route, the pill is
            // the way to it: the reader goes from "something under this is broken" to the broken
            // object in one click.
              <Tooltip title={childTooltip}>
                <span
                  className={styles.childHealth}
                  {...(childHref
                    ? {
                      'aria-label': childTooltip,
                      onClick: openWorstChild,
                      onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          openWorstChild()
                        }
                      },
                      role: 'button',
                      tabIndex: 0,
                    }
                    : {})}
                >
                  <span className={styles.childWhose}>{t('app.widgets.header.resources')}</span>
                  <StatusPill color={CHILD_STATE_COLOR[childHealth.state]} label={CHILD_STATE_LABEL[childHealth.state]} />
                </span>
              </Tooltip>
            )}
            {note?.text && (
            // Quiet by design: the pills stay true and keep their colour; this only says they are
            // about to change (e.g. a status that still describes the previous version of a spec).
              <Tooltip title={note.tooltip}>
                <span className={styles.note} tabIndex={note.tooltip ? 0 : undefined}>{note.text}</span>
              </Tooltip>
            )}
          </Flex>
          {progress && <HeaderProgress progress={progress} />}
          {resolvedSubtitle && <Typography.Paragraph className={styles.subtitle}>{withTimeTokens(resolvedSubtitle)}</Typography.Paragraph>}
        </div>

        {actions.length > 0 && (
          <Flex align='center' className={styles.actions} data-page-header='actions' gap='small'>
            {actions}
          </Flex>
        )}
      </Flex>
    </div>
  )
}

export default PageHeader
