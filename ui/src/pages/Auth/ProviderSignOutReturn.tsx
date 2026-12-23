import { Space, Typography } from 'antd'
import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'

import { useConfigContext } from '../../context/ConfigContext'
import { useTranslation } from '../../i18n'
import { spacing } from '../../theme/tokens'
import { finishProviderSignOut } from '../../utils/providerSignOut'

/**
 * The return of the sign-out trip through the identity provider (utils/providerSignOut). It finishes the trip and leaves for the sign-in page or
 * the provider's own sign-out page; it never opens a session, whatever the address says.
 */
const ProviderSignOutReturn = () => {
  const { t } = useTranslation()
  const { config } = useConfigContext()
  const [searchParams] = useSearchParams()
  const started = useRef(false)

  useEffect(() => {
    if (started.current) { return }
    started.current = true
    const code = searchParams.get('code')
    void finishProviderSignOut({ ...(code ? { code } : {}), error: searchParams.get('error'), state: searchParams.get('state') }, config?.api.AUTHN_API_BASE_URL ?? '')
      .then((to) => { window.location.replace(to) })
  }, [config, searchParams])

  return (
    <Space direction='vertical' size='large' style={{ alignItems: 'center', height: '100vh', justifyContent: 'center', padding: spacing.lg, width: '100%' }}>
      <Typography.Text>{t('app.auth.logout.in-progress')}</Typography.Text>
    </Space>
  )
}

export default ProviderSignOutReturn
