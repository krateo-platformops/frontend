/**
 * What a builder's address (isBuilderPath) shows when the Builders could NOT be read from the cluster.
 *
 * A builder's route only exists once its Builder CR is read (clusterBuilders.ts), so after a failed
 * read /portal-builder/compose and its siblings are addresses nothing serves. A bare 404 there would
 * blame the address for a broken cluster source; this says what actually failed, with the reason the
 * read gave. There is no bundled fallback to mount instead (ADR 0001).
 */
import { Result } from 'antd'

import { t } from '../../i18n'

export const buildersUnavailableTitle = (): string => t('app.builder.host.unavailable-title')

const BuildersUnavailable = ({ reason }: { reason: string }) => (
  <Result
    status='warning'
    subTitle={(
      <>
        <p>{`${buildersUnavailableTitle()}: ${reason}`}</p>
        <p>{t('app.builder.host.unavailable-text')}</p>
      </>
    )}
    title={buildersUnavailableTitle()}
  />
)

export default BuildersUnavailable
