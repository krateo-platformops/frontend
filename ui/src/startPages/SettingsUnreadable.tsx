import { Button } from 'antd'
import { useEffect, useState } from 'react'

import { plainButton, PortalNotice } from './PortalNotice'
import { startLanguage, startText } from './startPage'

/**
 * The portal's settings (config.json) could not be read: no answer in time, an error, or something that is not settings. Nothing below this
 * page has run, so a sign-in on its way (its code is still in the address, and unused) goes on when "Try again" has read them.
 */
export const SettingsUnreadable = ({ onRetry }: { onRetry: () => Promise<unknown> }) => {
  const [busy, setBusy] = useState(false)
  const language = startLanguage()
  const title = startText('app.shell.start.settings.title', language)
  // Still nobody's name in the tab: whose portal this is stands in the settings.
  useEffect(() => { document.title = title }, [title])
  return (
    <PortalNotice
      actions={(
        <Button
          className={plainButton}
          loading={busy}
          onClick={() => {
            setBusy(true)
            void onRetry().catch(() => undefined).finally(() => { setBusy(false) })
          }}
          type='primary'
        >
          {startText('app.shell.start.retry', language)}
        </Button>
      )}
      icon='gear'
      language={language}
      text={startText('app.shell.start.settings.text', language)}
      title={title}
    />
  )
}
