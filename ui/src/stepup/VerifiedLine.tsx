import { Typography } from 'antd'

import { t } from '../i18n'

/** "✓ Verified as <user> · until HH:MM": the line a gated action's dialog carries once the person has verified. */
const VerifiedLine = ({ until, username }: { until: string; username: string }) => (
  <Typography.Paragraph data-testid='step-up-verified' strong>
    {t('app.stepup.verified-line.text', { until, username })}
  </Typography.Paragraph>
)

export default VerifiedLine
