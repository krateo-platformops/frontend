import { findIconDefinition } from '@fortawesome/fontawesome-svg-core'
import type { IconName, IconPrefix, IconProp } from '@fortawesome/fontawesome-svg-core'
import { Card as AntdCard, Badge, Button, Tag, Tooltip } from 'antd'
import useApp from 'antd/es/app/useApp'
import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'

import { BrandBandFromConfig, BrandFrameContext } from '../../components/BrandFrame'
import { HideWhenEmptyFrame, useHideWhenEmpty } from '../../components/ChildReport'
import RefChild from '../../components/RefChild'
import StatusPill from '../../components/StatusPill'
import { withTimeTokens } from '../../components/TimeText/withTimeTokens'
import WidgetRenderer from '../../components/WidgetRenderer'
import { StaleMark } from '../../components/WidgetRenderer/StaleMark'
import { StaleGroupProvider, useStaleGroup } from '../../context/StaleNoteContext'
import { useHandleAction } from '../../hooks/useHandleActions'
import { useTranslation } from '../../i18n'
import { literalOf } from '../../i18n/resolveKeys'
import { FontAwesomeIcon, IconPlace } from '../../icons/FontAwesomeIcon'
import { everyIconLoaded, iconsInstalled } from '../../icons/registry'
import { useEveryIconWhen } from '../../icons/useEveryIcon'
import { useResumeStepUp } from '../../stepup/useResumeStepUp'
import { getColorCode } from '../../theme/palette'
import type { ResourcesRefs, WidgetAction, WidgetProps } from '../../types/Widget'
import { getEndpointUrl } from '../../utils/utils'

import styles from './Card.module.css'
import type { Card as WidgetType } from './Card.type'

export type CardWidgetData = WidgetType['spec']['widgetData']

/**
 * Resolve a FontAwesome icon name (e.g. "fa-aws", "fa-gauge") to a definition,
 * trying solid → brands → regular. The bare name defaults to the solid prefix,
 * where BRAND names (aws, google, …) don't exist — so without this they render as
 * a blank square. Falls back to a generic cube for unknown names.
 */
const resolveFaIcon = (name?: string): IconProp | undefined => {
  const iconName = (name ?? '').replace(/^fa-/, '') as IconName
  for (const prefix of ['fas', 'fab', 'far'] as IconPrefix[]) {
    const def = findIconDefinition({ iconName, prefix })
    if (def) { return def }
  }
  // The program carries only the icons it names; the rest is on its way (icons/registry.ts): draw nothing until it is here, then decide.
  if (iconsInstalled() && !everyIconLoaded()) { return undefined }

  return ['fas', 'cube']
}

const CardIcon = ({ name }: { name?: string }) => {
  const resolved = resolveFaIcon(name)
  useEveryIconWhen(resolved === undefined, name)

  // Its place is held while the file with every icon is on its way, so the card does not move when the icon arrives; if the file never comes the place stays empty.
  if (resolved === undefined) { return <IconPlace /> }

  return <FontAwesomeIcon icon={resolved} />
}

/**
 * The card's icon on its soft tint. Floated into the card's top-right corner when the header has nothing there; `inline`, first in the
 * header's right side, beside the `extra` it would have covered there (frontend#1539).
 */
const CardIconBadge = ({ icon, inline = false }: { icon: { color?: string; name?: string }; inline?: boolean }) => (
  <span
    className={inline ? styles.iconInline : styles.iconFloat}
    style={{ backgroundColor: `color-mix(in srgb, ${getColorCode(icon.color)} 14%, var(--light-color))`, color: getColorCode(icon.color) }}
  >
    <CardIcon name={icon.name} />
  </span>
)

const FooterItem = ({ resourceRefId, resourcesRefs }: { resourceRefId: string; resourcesRefs: ResourcesRefs }) => {
  const endpoint = getEndpointUrl(resourceRefId, resourcesRefs)
  if (!endpoint) { return null }

  // WidgetRenderer shows its own sized skeleton while loading, so the item keeps one stable
  // box across load → loaded. (Previously a `while-loading` class capped it to 100×100, which
  // snapped to the natural size on load — a visible pop.)
  return (
    <div className={styles.item}>
      <WidgetRenderer widgetEndpoint={endpoint}/>
    </div>
  )
}

/**
 * `collapsedHeight`: the body drawn cut to that height, fading out at the bottom, with one button that
 * opens it whole and closes it again. The body's own height is watched (its widgets arrive after the
 * card), so a body no taller than the cut is drawn whole, with no fade and no button.
 */
const CollapsibleBody = ({ children, collapseLabel, collapsedHeight, expandLabel, id }: { children: ReactNode; collapseLabel: string; collapsedHeight: number; expandLabel: string; id: string }) => {
  const inner = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [taller, setTaller] = useState(false)

  useLayoutEffect(() => {
    const content = inner.current
    if (!content) { return undefined }
    const measure = () => { setTaller(content.scrollHeight > collapsedHeight + 1) }
    measure()
    if (typeof ResizeObserver === 'undefined') { return undefined }
    const observer = new ResizeObserver(measure)
    observer.observe(content)
    return () => { observer.disconnect() }
  }, [collapsedHeight])

  const cut = taller && !open
  return (
    <>
      <div
        className={cut ? `${styles.clip} ${styles.cut}` : styles.clip}
        data-cut={cut ? 'true' : undefined}
        id={id}
        style={cut ? { maxHeight: collapsedHeight } : undefined}
      >
        <div ref={inner}>{children}</div>
      </div>
      {taller && (
        <Button
          aria-controls={id}
          aria-expanded={open}
          className={styles.clipToggle}
          icon={<FontAwesomeIcon icon={['fas', open ? 'chevron-up' : 'chevron-down'] as IconProp} />}
          iconPosition='end'
          onClick={() => { setOpen((was) => !was) }}
          size='small'
        >
          {open ? collapseLabel : expandLabel}
        </Button>
      )}
    </>
  )
}

/** antd Badge status names, as `extraStatus` spells them, in the palette StatusPill reads. */
const BADGE_STATUS_COLOR: Record<string, string> = {
  default: 'gray',
  error: 'error',
  processing: 'cyan',
  success: 'success',
  warning: 'warning',
}

const Card = ({ deniedRefIds, failedRefs, resourcesRefs, uid, widget, widgetData }: WidgetProps<CardWidgetData>) => {
  const { t } = useTranslation()
  const { notification } = useApp()
  const { handleAction, isActionLoading } = useHandleAction()

  // antd Card reserves `actions` for footer nodes, so the Krateo event map is `widgetActions`.
  const { afterCard, anchorId, brand, centered, clickActionId, collapseLabel, collapsedHeight, cover, expandLabel, extra, extraRefId, extraStatus, extraVariant, footer, headerLeft, hideWhenEmpty, icon, items = [], legend, live, maxWidth, size, tags, title, titleVariant, tooltip, variant, widgetActions } = widgetData
  const coverEndpoint = cover ? getEndpointUrl(cover, resourcesRefs) : undefined
  // `brand`: the sign-in card's band (logo from the frontend's own config.login, never from the CR)
  // across the top, above any `cover` widget. The installation line is drawn by the heading of the
  // framed content (BrandFrameContext), so it goes with that heading.
  const coverWidget = coverEndpoint ? <WidgetRenderer widgetEndpoint={coverEndpoint} /> : undefined
  const coverNode = brand ? <><BrandBandFromConfig />{coverWidget}</> : coverWidget
  // The frame options, all opt-in: absent, the card's class, body class and style are as before.
  // `maxWidth` travels as a custom property so the phone rule (Card.module.css) can lift the cap.
  const capped = typeof maxWidth === 'number' && maxWidth > 0
  const frameStyle = capped ? { '--card-max-width': `${maxWidth}px` } as CSSProperties : undefined
  const anchorStyle = anchorId ? { scrollMarginTop: 80 } : undefined

  // `afterCard`: the children it names (by resourceRefId, among `items`) leave the card's body and
  // render after the card, in `items` order — ONE placement in the DOM, so the reading order is the
  // body, then them, at every width. The card and that slot then form a column, which takes the
  // column options (`centered`, `maxWidth`); on a phone a branded column is one surface with the
  // slot as its last row (Card.module.css). An entry naming no item is ignored.
  const slotIds = new Set((afterCard ?? []).map(({ resourceRefId }) => resourceRefId))
  const indexed = items.map((item, index) => ({ index, item }))
  const slotItems = indexed.filter(({ item }) => slotIds.has(item.resourceRefId))
  const bodyItems = slotItems.length ? indexed.filter(({ item }) => !slotIds.has(item.resourceRefId)) : indexed
  const hasSlot = slotItems.length > 0
  // `hideWhenEmpty`: only the entries of `items` count (the cover, the header's extra widget and the footer are the card's own parts, not what it holds).
  const { registry, verdict } = useHideWhenEmpty(!!hideWhenEmpty, indexed.length)
  const columnClasses = [centered ? styles.centered : '', capped ? styles.capped : ''].filter(Boolean)
  const frameClasses = [brand ? styles.branded : '', ...(hasSlot ? [] : columnClasses)].filter(Boolean).join(' ')
  // With a slot the column carries --card-max-width; the card keeps only an anchor's scroll margin.
  const ownFrameStyle = hasSlot ? undefined : frameStyle
  const cardStyle = ownFrameStyle || anchorStyle ? { ...anchorStyle, ...ownFrameStyle } : undefined
  // #83 §0.7: a real header-action slot — a nested widget (e.g. a Button with its own action) in the
  // card header's top-right, distinct from the plain-text `extra`. Unlike `extra` + `clickActionId`
  // (which makes the WHOLE card the click target), this action is self-contained.
  const extraEndpoint = extraRefId ? getEndpointUrl(extraRefId, resourcesRefs) : undefined

  const action: WidgetAction | undefined = Object.values(widgetActions ?? {})
    .flat()
    .find(({ id }) => id === clickActionId)

  const onClick = async (stepUpAcr?: string) => {
    if (!action) {
      if (clickActionId) {
        notification.error({
          description: t('app.widgets.form.no-action', { id: clickActionId }),
          message: t('app.common.actions.error-title'),
        })
      }

      return
    }

    await handleAction(action, resourcesRefs, undefined, widget, undefined, deniedRefIds, undefined, undefined, undefined, undefined, undefined, stepUpAcr)
  }

  // A click that was waiting on a step-up reopens its dialog once the person is verified.
  useResumeStepUp(widget, ({ actionId }, acr) => (actionId === action?.id ? onClick(acr) : undefined))

  const handleClick = () => {
    onClick().catch((error) => {
      console.error('Error in panel click handler:', error)
    })
  }

  // a11y: a clickable Card (one with a clickActionId) must be keyboard-operable — focusable,
  // announced as an actionable control, and activated by Enter/Space. A non-interactive card
  // (no clickActionId) stays a plain, non-focusable container.
  const isClickable = Boolean(clickActionId)
  const onKeyDown = isClickable
    ? (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        handleClick()
      }
    }
    : undefined

  const panelHeader = (
    <div className={styles.bodyHeader}>
      <div>{headerLeft}</div>
    </div>
  )
  const panelFooter = (
    <div className={`${styles.footer} ${!tags && footer?.length === 1 ? styles.single : ''}`}>
      {tags && tags.length > 0 && (
        <div className={styles.tags}>
          {tags.map((tag, index) => (
            <Tag key={`tag-${index}`}>{tag}</Tag>
          ))}
        </div>
      )}

      {footer && footer.length > 0 && (
        <div className={styles.items}>
          {footer.map(({ resourceRefId }, index) => (
            <FooterItem
              key={`${uid}-footer-${index}`}
              resourceRefId={resourceRefId}
              resourcesRefs={resourcesRefs}
            />
          ))}
        </div>
      )}
    </div>
  )

  // #86: the extra-value node (status pill / plain text) as a helper — keeps the `extra` JSX below
  // free of a nested ternary (no-nested-ternary).
  //
  // C24: both pill variants are the one StatusPill. `badge` was an antd Badge restyled as a
  // mono-uppercase glowing chip and `tag` a bare antd Tag with the palette tint, so a composition's
  // "NotSynced" in its rail read NOTSYNCED, inches from the "NotReady" pill in its header. Same
  // vocabulary, same object. `badge` keeps antd's Badge status names as its input.
  //
  // `extra` may carry time tokens ({ago:<ISO>}…, components/TimeText/withTimeTokens), written in the browser;
  // an extra without one is the same string.
  const renderExtraValue = () => {
    if (extraVariant === 'badge' || extraVariant === 'tag') {
      const status = extraStatus ?? (extraVariant === 'badge' ? 'processing' : undefined)
      return <StatusPill color={status ? (BADGE_STATUS_COLOR[status] ?? status) : undefined} label={withTimeTokens(extra)} stateLabel={literalOf(widgetData, 'extra')} />
    }
    return withTimeTokens(extra)
  }

  // The question mark stands directly after the title (the card's own words), not alone at the far edge; a card with no
  // title has nothing to stand after, so it keeps it in the extra.
  const helpButton = tooltip
    ? (
      <Tooltip title={tooltip}>
        {/* C9: a Tooltip describes, it does not name — an icon-only button needs its own label. */}
        <Button aria-label={t('app.widgets.card.more-info')} className={title ? styles.help : undefined} icon={<FontAwesomeIcon icon={['fas', 'circle-question'] as IconProp} />} type='text' />
      </Tooltip>
    )
    : null

  const body = (
    <div className={`${styles.body} ${icon && !headerLeft ? styles.clearsIcon : ''}`}>
      {bodyItems.map(({ index, item: { resourceRefId } }) => (
        <RefChild
          deniedRefIds={deniedRefIds} failedRefs={failedRefs}
          key={`${uid}-${index}`}
          label={t('app.widgets.noun.card-item')}
          registry={hideWhenEmpty ? registry : undefined}
          resourceRefId={resourceRefId}
          resourcesRefs={resourcesRefs}
        />
      ))}
    </div>
  )

  // A card whose header holds everything (a title, a pill, a button) and that has no entry, icon, left header or footer draws no body:
  // an empty one still cost its padding, a strip under the header. The header's own padding then closes the card.
  // A header that holds anything at its right (the `extra` text, a widget, a legend or the help button) takes the icon beside it: floated
  // into the corner, the icon was drawn on top of it (frontend#1539). Without one, the icon floats into the corner as before.
  const hasExtra = !!extra || (!!tooltip && !title) || !!extraEndpoint || (!!legend && legend.length > 0)
  const floatIcon = !!icon && !hasExtra
  // The tags are drawn in the footer's row, with or without footer widgets: they waited for a footer before (frontend#1536).
  const hasFooter = (!!footer && footer.length > 0) || (!!tags && tags.length > 0)
  const hasBody = floatIcon || !!headerLeft || hasFooter || bodyItems.length > 0

  // What may be out of date in the card, or the card's own answer: one dot in the title row (or, without a title, in the corner). A card
  // without a title inside another card leaves it to that one.
  const { group, label: staleLabel } = useStaleGroup(t('app.widgets.stale-serve.part.card'), !title)

  const cardFrame = (
    <AntdCard
      className={[`${styles.panel} ${action ? styles.clickable : ''} ${!title && !cover && !footer && !brand && !!items?.length ? styles.statCard : ''}`, frameClasses].filter(Boolean).join(' ')}
      classNames={{ body: brand ? `${styles.bodyWrapper} ${styles.brandBody}` : styles.bodyWrapper, header: hasBody ? styles.header : `${styles.header} ${styles.headerOnly}`, title: styles.title }}
      cover={coverNode}
      // Marks the branded frame for the page that holds it: a public page keeps its band at the top of a phone (PublicPage.module.css).
      data-brand={brand ? '' : undefined}
      // `anchorId` makes this panel an in-page scroll target: a `[…](#anchorId)` link (e.g. from a
      // summary/table-of-contents Markdown widget) scrolls here. scroll-margin-top clears the sticky
      // app header so the panel top isn't hidden under it. (issue #69 — summary bullets as a ToC.)
      extra={
        hasExtra
          ? (
            <>
              {icon && <CardIconBadge icon={icon} inline />}
              {legend && legend.length > 0 && (
                <div className={styles.legend}>
                  {legend.map((entry, index) => (
                    <span className={styles.legendItem} key={`${uid}-legend-${index}`}>
                      <span className={styles.legendSwatch} style={{ background: getColorCode(entry.color) }} />
                      {entry.label}
                    </span>
                  ))}
                </div>
              )}
              {extra && renderExtraValue()}
              {/* #83 §0.7: a real widget (e.g. a Button) in the header top-right, with its own action. */}
              {extraEndpoint && <WidgetRenderer widgetEndpoint={extraEndpoint} />}
              {tooltip && !title && helpButton}
            </>
          )
          : undefined
      }
      id={anchorId ?? undefined}
      key={uid}
      loading={isActionLoading}
      onClick={isClickable ? handleClick : undefined}
      onKeyDown={onKeyDown}
      role={isClickable ? 'button' : undefined}
      size={size}
      style={cardStyle}
      tabIndex={isClickable ? 0 : undefined}
      title={
        title
          ? (
            <div className={`${styles.title} ${titleVariant === 'eyebrow' ? styles.eyebrow : ''}`}>
              {staleLabel && <StaleMark label={staleLabel} />}
              <div className={styles.text}>
                <Tooltip title={title}>
                  {title}
                </Tooltip>
              </div>
              {live && <Badge className={styles.liveBadge} status='processing' text={t('app.widgets.card.live')} />}
              {helpButton}
            </div>
          )
          : undefined
      }
      variant={variant}
    >
      {staleLabel && !title && hasBody && <StaleMark corner label={staleLabel} />}
      {icon && floatIcon && <CardIconBadge icon={icon} />}
      {hasBody && (
        <BrandFrameContext.Provider value={!!brand}>
          <div className={styles.content}>
            {headerLeft && panelHeader}
            {typeof collapsedHeight === 'number' && collapsedHeight > 0
              ? (
                <CollapsibleBody
                  collapseLabel={collapseLabel ?? t('app.widgets.card.show-less')}
                  collapsedHeight={collapsedHeight}
                  expandLabel={expandLabel ?? t('app.widgets.card.show-all')}
                  id={`${uid}-body`}
                >
                  {body}
                </CollapsibleBody>
              )
              : body}
            {hasFooter && panelFooter}
          </div>
        </BrandFrameContext.Provider>
      )}
    </AntdCard>
  )
  const card = <StaleGroupProvider value={group}>{cardFrame}</StaleGroupProvider>

  if (!hasSlot) { return <HideWhenEmptyFrame enabled={!!hideWhenEmpty} verdict={verdict}>{card}</HideWhenEmptyFrame> }

  return (
    <HideWhenEmptyFrame enabled={!!hideWhenEmpty} verdict={verdict}>
      <div className={[styles.column, brand ? styles.columnBranded : '', ...columnClasses].filter(Boolean).join(' ')} style={frameStyle}>
        {card}
        <div className={styles.afterCard}>
          {slotItems.map(({ index, item: { resourceRefId } }) => (
            <RefChild
              deniedRefIds={deniedRefIds} failedRefs={failedRefs}
              key={`${uid}-${index}`}
              label={t('app.widgets.noun.card-item')}
              registry={hideWhenEmpty ? registry : undefined}
              resourceRefId={resourceRefId}
              resourcesRefs={resourcesRefs}
            />
          ))}
        </div>
      </div>
    </HideWhenEmptyFrame>
  )
}

export default Card
