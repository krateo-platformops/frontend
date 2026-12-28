import type { IconProp } from '@fortawesome/fontawesome-svg-core'

import { useThemeMode } from '../../context/ThemeModeContext'
import { useTranslation } from '../../i18n'
import HeaderIconButton from '../HeaderIconButton'

/** Header control that toggles the app between light and dark color modes. */
const ThemeToggle = () => {
  const { t } = useTranslation()
  const { mode, modeLocked, toggle } = useThemeMode()
  const isDark = mode === 'dark'
  // ONE name for the control, said by the tooltip and by assistive technology alike: what pressing it does, which also says
  // the mode it is in now (a toggle whose name changes with its state does not also carry aria-pressed).
  const name = isDark ? t('app.shell.user-menu.switch-to-light') : t('app.shell.user-menu.switch-to-dark')

  // The saved Theme fixes the mode: a switch would be put back at once, so there is none.
  if (modeLocked) { return null }

  return (
    // #80 §0.10: `fa-sun` at 16px read as a gear/cog — the conventional half-stroke "contrast"
    // glyph is an unambiguous theme toggle, and the tooltip conveys the direction.
    // #80 §0.7: geometry now comes from HeaderIconButton, not an inline 36×36 that happened to
    // match the bell's CSS-module 36×36 by coincidence.
    <HeaderIconButton
      ariaLabel={name}
      icon={['fas', 'circle-half-stroke'] as IconProp}
      onClick={toggle}
      tooltip={name}
    />
  )
}

export default ThemeToggle
