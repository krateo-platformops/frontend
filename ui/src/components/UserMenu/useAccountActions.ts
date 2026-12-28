import { App } from 'antd'

import { useConfigContext } from '../../context/ConfigContext'
import { useSignOut } from '../../hooks/useSignOut'
import { isSupportedLocale, setLocale, useLocale, useTranslation } from '../../i18n'
import { usePersonalLocale } from '../../i18n/usePersonalLocale'

/**
 * What the account menu and the Profile page both do for a person: choose a language and sign out. One
 * place, so the two surfaces cannot drift apart.
 *
 * The new language applies only AFTER the write to the person's own ConfigMap has landed. If it fails the
 * choice stays where it was and the person is told it was not saved: the portal never shows a language it
 * could not keep. No reload: setLocale re-renders what depends on it in place.
 *
 * Sign out is shared with /logout and the session-expired prompt (utils/logout.signOut): it wipes the client
 * session and ends the identity provider's session. config.json is refetched after the wipe so the
 * post-redirect bootstrap starts clean.
 */
export const useAccountActions = () => {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const { refetch } = useConfigContext()
  const { signOut, signingOut } = useSignOut()
  const locale = useLocale()
  const { available: languageAvailable, save: saveLocale } = usePersonalLocale()

  const chooseLanguage = async (key: string) => {
    if (!isSupportedLocale(key) || key === locale) { return }
    try {
      await saveLocale(key)
      await setLocale(key)
    } catch (error) {
      console.error('language: not saved', error)
      void message.error(t('app.shell.user-menu.language-not-saved'))
    }
  }

  const onSignOut = () => signOut('/login', async () => { await refetch() })

  return { chooseLanguage, languageAvailable, locale, onSignOut, signingOut }
}
