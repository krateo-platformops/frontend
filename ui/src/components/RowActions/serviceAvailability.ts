import { t } from '../../i18n'
import { useWidgetTransport } from '../../transport/widgetTransport'
import type { WidgetAction } from '../../types/Widget'

/** The reason a `service` action cannot be used, or undefined when it can (or is not one). */
export const serviceUnavailableReason = (action: WidgetAction | undefined, listed: ((service: string) => boolean) | undefined): string | undefined => (
  action?.type === 'service' && !listed?.(action.service) ? t('app.common.actions.service.unavailable') : undefined
)

/**
 * For a widget that draws `service` actions: is this action unusable here? An install that does not list its service,
 * or a public page (no `service` on its transport), draws it disabled and says why, instead of a button that does nothing.
 */
export const useServiceUnavailable = (): ((action: WidgetAction | undefined) => string | undefined) => {
  const { service } = useWidgetTransport()

  return (action) => serviceUnavailableReason(action, service?.listed)
}
