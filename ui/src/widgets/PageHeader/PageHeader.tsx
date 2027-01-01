import { Flex, Tooltip, Typography } from 'antd'

import { textWithLinks } from '../../components/AppLink/textWithLinks'
import StatusPill from '../../components/StatusPill'
import { withTimeTokens } from '../../components/TimeText/withTimeTokens'
import WidgetRenderer from '../../components/WidgetRenderer'
import { StaleMark } from '../../components/WidgetRenderer/StaleMark'
import { PageLoopNotice, usePageNoticeSlot } from '../../context/PageLoopNoticeContext'
import { StaleGroupProvider, useStaleGroup } from '../../context/StaleNoteContext'
import { useTranslation } from '../../i18n'
import { literalOf } from '../../i18n/resolveKeys'
import type { WidgetProps } from '../../types/Widget'
import { resolveLocalTokens } from '../../utils/localTokens'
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
  const { t } = useTranslation()
  // What may be out of date in the header, its buttons included: one dot before the title.
  const { group, label: staleLabel } = useStaleGroup(t('app.widgets.stale-serve.part.header'))
  // The page's one warning about parts that stopped (context/PageLoopNoticeContext) is said under the title, by the first header on the page.
  const holdsPageNotice = usePageNoticeSlot()
  const { counter, counterLabel, items, note, progress, subtitle, subtitleLinks, tags, tagsPlacement, title } = widgetData

  /*
   * No composed-children pill. Until 2026-12 this header added "resources <worst child>" beside the
   * subject's own pill, from the page's tree Listy. On the composition page (its only consumer) it
   * read as a second, contradicting status — "Ready  resources ReadyUnknown" for a Role with no
   * readiness to check — and the Status panel under the header already says how many resources are
   * ready, converging or unjudged, in words. The pill states the subject; the page states the rest.
   */

  // Resolve client-side tokens the same way Paragraph does. The chart emits `{greeting}` (the whole phrase,
  // from the catalog: "Good evening" / "Buonasera") or the older `{localTimeOfDay}`, and
  // `{displayName}` LITERALLY and expects the browser to substitute them — server-side they would
  // be wrong, because snowplow caches a no-apiRef widget's rendered output with `now` frozen and
  // no read sends the signed-in person's name.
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

  // The SAME component the Tag widget draws, not a second pill that happens to agree. Colour resolves through the shared
  // palette, never an antd preset, and the leading status dot comes with it: a header pill and the pill in the table under it
  // must be the same object, or the difference shows up as a 6px circle nobody can explain.
  // Each pill has its own place: `placement` on the tag, else the header's `tagsPlacement` (below = under the subtitle).
  const defaultPlace = tagsPlacement === 'below' ? 'belowSubtitle' : 'title'
  const pillsAt = (place: 'belowSubtitle' | 'belowTitle' | 'title') => (tags ?? []).flatMap((tag, index) => (
    (tag.placement ?? defaultPlace) === place
      ? [<StatusPill color={tag.color} key={`${uid}-tag-${index}`} label={withTimeTokens(tag.label)} stateLabel={literalOf(tag, 'label')} />]
      : []
  ))
  const titlePills = pillsAt('title')
  const belowTitlePills = pillsAt('belowTitle')
  const belowSubtitlePills = pillsAt('belowSubtitle')

  return (
    <StaleGroupProvider value={group}>
      <div className={styles.header} key={uid}>
        {/* P26: two columns. The text block (title line, subtitle under it) on the left; the actions on
            the right, one row, centred on the WHOLE block — between the title and the subtitle when
            there is one, level with the title when there is not. When the line is tight the text
            wraps first; only past that do the actions drop under it, still one row, still right. */}
        <Flex align='center' className={styles.top} gap='middle' justify='space-between' wrap>
          <div className={styles.text}>
            <Flex align='center' className={styles.titleLine} gap='small' wrap>
              {staleLabel && <StaleMark label={staleLabel} />}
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

              {titlePills}

              {note?.text && (
              // Quiet by design: the pills stay true and keep their colour; this only says they are
              // about to change (e.g. a status that still describes the previous version of a spec).
                <Tooltip title={note.tooltip}>
                  <span className={styles.note} tabIndex={note.tooltip ? 0 : undefined}>{note.text}</span>
                </Tooltip>
              )}
            </Flex>
            {/* `placement: belowTitle`: the pill on a line of its own under the title. */}
            {belowTitlePills.length > 0 && <Flex align='center' className={styles.tagsBelowTitle} gap='small' wrap>{belowTitlePills}</Flex>}
            {progress && <HeaderProgress progress={progress} />}
            {resolvedSubtitle && <Typography.Paragraph className={styles.subtitle}>{textWithLinks(resolvedSubtitle, subtitleLinks)}</Typography.Paragraph>}
            {/* `tagsPlacement: below` (or a tag's `placement: belowSubtitle`): the pills on a row of their own under the text, where they are read after it. */}
            {belowSubtitlePills.length > 0 && <Flex align='center' className={styles.tagsBelow} gap='small' wrap>{belowSubtitlePills}</Flex>}
          </div>

          {actions.length > 0 && (
            <Flex align='center' className={styles.actions} data-page-header='actions' gap='small' justify='flex-end' wrap>
              {actions}
            </Flex>
          )}
        </Flex>
        {holdsPageNotice && <PageLoopNotice />}
      </div>
    </StaleGroupProvider>
  )
}

export default PageHeader
