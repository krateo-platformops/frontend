import { WarningOutlined } from '@ant-design/icons'
import { Tooltip, Typography } from 'antd'
import { useLayoutEffect } from 'react'

import { useTranslation } from '../../i18n'
import type { RefFailure, ResourcesRefs } from '../../types/Widget'
import { getEndpointUrl } from '../../utils/utils'
import { useChildReporter } from '../ChildReport'
import type { ChildRegistry } from '../ChildReport'
import WidgetRenderer from '../WidgetRenderer'
import { PartWithoutAddress } from '../WidgetStates'

import FailedPart from './FailedPart'

/**
 * X4 — one visible result for one authoring mistake, in every container.
 *
 * A `resourceRefId` with no matching `resourcesRefs` entry used to behave four different ways
 * depending purely on which container it sat in: Row/Col/Flex/Card dropped the child silently,
 * Table rendered a dash indistinguishable from an empty value, PageHeader logged a bespoke error,
 * and only Tabs told the author what was wrong. This is Tabs' behaviour, lifted.
 *
 * THE PART THAT IS NOT COSMETIC — why `deniedRefIds` exists:
 *
 * `WidgetRenderer` filters `allowed: false` refs out of the list before any container sees it, so
 * at this layer an RBAC-DENIED child is byte-identical to a typo'd one. Rendering a loud error for
 * every unresolvable ref would therefore announce the existence of resources outside the caller's
 * scope on every partially-permitted page — exactly the leak X2 decided against, where a denial
 * reading as absence is the deliberate position.
 *
 * So the denied ids are passed down ALONGSIDE the filtered list, and a denied ref still renders as
 * nothing. That filter cannot simply be removed instead: `navModel.isNavEntryAllowed` decides nav
 * visibility by presence in the filtered list, so un-filtering would make every denied nav entry
 * appear. This is additive for that reason.
 */
export type RefChildProps = {
  /** Ids the RBAC filter removed. A ref listed here renders as nothing — never as an error. */
  deniedRefIds?: string[]
  /**
   * `block` renders the full Result (a tab, a page section, a card body).
   * `inline` renders a compact marker — a Result inside a table cell would destroy row height.
   */
  density?: 'block' | 'inline'
  /** Parts snowplow reported as failed, by id: shown in the slot (FailedPart), unlike a denial. */
  failedRefs?: Record<string, RefFailure>
  /** What the author called this slot, e.g. 'tab' or 'column'. Names the thing that failed. */
  label?: string
  /** The registry of a container with `hideWhenEmpty`: this child tells it whether it drew something (ChildReport). */
  registry?: ChildRegistry
  resourceRefId: string
  resourcesRefs: ResourcesRefs
  /** `false`: nothing is drawn for the child while its own answer is awaited (the item's `skeleton: false`); a failed read still shows. */
  skeleton?: boolean
}

/**
 * What `RefChild` would render, without rendering it.
 *
 * Row needs this: a DANGLING ref must keep its `AntdColumn` wrapper so the grid does not reflow
 * around the error, but a DENIED ref must drop the whole column exactly as it does today — an
 * empty column of the same span would both look broken and hint that something was removed, which
 * is the leak X2 rules out.
 */
/**
 * When EVERY part the answer lists lacks an address (the page was refreshed while the thing it showed was deleted, say), the same sentence below one
 * another says nothing more: it is shown once, in the place of the first, and the others draw nothing (and, in a Row, no empty column). When some part
 * has an address, each one without it is shown as before. A ref the answer does not list at all (a typo) is never one of these.
 */
const isRepeatedMissing = (resourceRefId: string, resourcesRefs: ResourcesRefs): boolean => {
  const listed = resourcesRefs?.items ?? []
  if (listed.length < 2 || listed.some((item) => item.path)) { return false }
  return listed.some(({ id }) => id === resourceRefId) && listed[0]?.id !== resourceRefId
}

export const refChildState = (
  resourceRefId: string,
  resourcesRefs: ResourcesRefs,
  deniedRefIds?: string[],
  failedRefs?: Record<string, RefFailure>,
): 'dangling' | 'denied' | 'failed' | 'ok' | 'repeat' => {
  if (getEndpointUrl(resourceRefId, resourcesRefs)) { return 'ok' }
  // A failure keeps its slot, like a dangling ref and unlike a denial (FailedPart).
  if (failedRefs?.[resourceRefId]) { return 'failed' }
  if (deniedRefIds?.includes(resourceRefId)) { return 'denied' }
  return isRepeatedMissing(resourceRefId, resourcesRefs) ? 'repeat' : 'dangling'
}

/** The references already named in the console: once each, however often the page draws. */
const told = new Set<string>()

const RefChild = ({ deniedRefIds, density = 'block', failedRefs, label, registry, resourceRefId, resourcesRefs, skeleton }: RefChildProps) => {
  const { t } = useTranslation()
  const noun = label ?? t('app.common.ref-child.default-label')
  const endpoint = getEndpointUrl(resourceRefId, resourcesRefs)
  const report = useChildReporter(registry)
  const denied = !endpoint && !failedRefs?.[resourceRefId] && !!deniedRefIds?.includes(resourceRefId)
  // The widget reports its own reading through WidgetRenderer; the three cases below never reach it.
  useLayoutEffect(() => {
    if (!endpoint) { report?.(denied ? 'empty' : 'shown') }
  }, [denied, endpoint, report])

  if (endpoint) {
    return <WidgetRenderer onState={report} skeleton={skeleton} widgetEndpoint={endpoint} />
  }

  // snowplow could not load it (a failure, not a denial): say so in the slot.
  const failure = failedRefs?.[resourceRefId]
  if (failure) {
    return <FailedPart density={density} failure={failure} />
  }

  // X2: a denial reads as absence. Deliberately indistinguishable from the ref never existing.
  if (denied) {
    return null
  }

  if (isRepeatedMissing(resourceRefId, resourcesRefs)) { return null }

  // The reference has no address: the page says so in plain words, the id is for whoever reads the console.
  if (!told.has(resourceRefId)) {
    told.add(resourceRefId)
    console.warn(`A part of the page has no address: resourceRefId ${resourceRefId} (${noun}) was left without a path.`)
  }

  if (density === 'inline') {
    return (
      <Tooltip title={t('app.common.widget-states.no-address.title')}>
        <Typography.Text type='danger'><WarningOutlined /></Typography.Text>
      </Tooltip>
    )
  }

  return <PartWithoutAddress />
}

export default RefChild
