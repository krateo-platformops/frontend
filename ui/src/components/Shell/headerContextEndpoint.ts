/**
 * The `header-context` flex's /call read, built from config alone: its namespace is the INIT
 * endpoint's (nothing hardcoded; `krateo-system` when INIT names none). One builder for the header
 * that renders it (Shell HeaderContext) and the prefetch that reads it at mount (ShellStaticPrefetch),
 * so the two cannot disagree about the endpoint.
 */
import { getResourceEndpoint } from '../../utils/utils'

export const headerContextEndpoint = (init: string | undefined): string => {
  const namespace = new URLSearchParams((init ?? '').split('?')[1] ?? '').get('namespace') ?? 'krateo-system'
  return getResourceEndpoint({ apiVersion: 'widgets.templates.krateo.io/v1beta1', name: 'header-context', namespace, resource: 'flexes' })
}
