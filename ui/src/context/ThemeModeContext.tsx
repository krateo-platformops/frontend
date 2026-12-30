import { RightOutlined } from '@ant-design/icons'
import { ConfigProvider } from 'antd'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { t } from '../i18n'
import { antdLocaleOf, useLocale } from '../i18n/locale'
import { getAntdTheme, type ThemeSeeds } from '../theme/themeSeeds'
import { cssVariables, type ThemeMode } from '../theme/tokens'

const STORAGE_KEY = 'krateo-theme-mode'
// Whether the saved Theme fixed the mode the last time it was read. Remembered so the switches are decided from the first render of the next page load:
// a switch is not drawn and then taken away when the Theme arrives.
const LOCK_KEY = 'krateo-theme-mode-locked'

const getInitialLocked = (): boolean => {
  try {
    return localStorage.getItem(LOCK_KEY) === 'true'
  } catch {
    return false
  }
}

const getInitialMode = (): ThemeMode => {
  // Storage can throw on access (blocked by policy, a sandboxed frame, a private window): the
  // person's choice is then simply not remembered, never an exception out of the first render.
  let stored: string | null = null
  try { stored = localStorage.getItem(STORAGE_KEY) } catch { /* storage denied: follow the OS */ }
  if (stored === 'light' || stored === 'dark') {
    return stored
  }

  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

interface ThemeModeContextValue {
  mode: ThemeMode
  /** True when the saved platform Theme fixes the mode: a switch to the other mode is put back at once, so no switch is drawn. Set by the Theme widget. */
  modeLocked: boolean
  setModeLocked: (locked: boolean) => void
  /** The values the saved platform Theme gave, while its widget is there; undefined = the default brand. */
  seeds: ThemeSeeds | undefined
  /** The values a saved platform Theme offers the antd theme (primary, page, card, border, text, font); undefined = the default brand. Set by the Theme widget. */
  setThemeSeeds: (seeds: ThemeSeeds | undefined) => void
  setMode: (mode: ThemeMode) => void
  toggle: () => void
}

const ThemeModeContext = createContext<ThemeModeContextValue | undefined>(undefined)

export const useThemeMode = (): ThemeModeContextValue => {
  const context = useContext(ThemeModeContext)
  if (!context) {
    throw new Error('useThemeMode must be used within a ThemeModeProvider')
  }

  return context
}

/** The active mode where a provider exists, light otherwise — for leaf components (e.g. a widget
 * rendered in a test or the visual harness) that only need to pick a per-mode value. */
export const useThemeModeOrLight = (): ThemeMode => useContext(ThemeModeContext)?.mode ?? 'light'

/**
 * Owns the active color mode (light/dark), the antd `ConfigProvider` theme, and
 * the `:root` CSS custom properties consumed by `*.module.css`. The mode is
 * seeded from localStorage, falling back to the OS `prefers-color-scheme`, and
 * persisted on change. CSS variables + the `data-theme` attribute are applied
 * synchronously during render so there is no flash on first paint or on toggle.
 */
export const ThemeModeProvider = ({ children }: { children: ReactNode }) => {
  const [mode, setMode] = useState<ThemeMode>(getInitialMode)
  const [modeLocked, setModeLockedState] = useState<boolean>(getInitialLocked)
  const setModeLocked = useCallback((locked: boolean) => {
    setModeLockedState(locked)
    try { localStorage.setItem(LOCK_KEY, String(locked)) } catch { /* storage denied: not remembered */ }
  }, [])
  const [seeds, setThemeSeeds] = useState<ThemeSeeds | undefined>(undefined)
  // One theme object per (mode, saved values): a fresh one on every render would re-render every antd component under it.
  const antdTheme = useMemo(() => getAntdTheme(mode, seeds), [mode, seeds])
  // antd's own text (a Table's empty state, a DatePicker's placeholder and month names) follows the
  // portal's locale: the pack is chosen by the same value the catalog and dayjs follow (i18n/locale.ts).
  const locale = useLocale()

  // Apply synchronously (matches the prior cssVariables()-in-render pattern) so
  // the variables/attribute are set before children read them — no FOUC.
  // Keyed on the mode, not on every render: the Theme widget sets the tenant primary (state below) from
  // an effect, and the re-render that causes must not re-emit the defaults over the overrides the
  // widget has just put on :root.
  useMemo(() => cssVariables(mode), [mode])
  document.documentElement.dataset.theme = mode

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, mode) } catch { /* storage denied: not remembered */ }
  }, [mode])

  const value: ThemeModeContextValue = {
    mode,
    modeLocked,
    seeds,
    setMode,
    setModeLocked,
    setThemeSeeds,
    toggle: () => setMode((current) => (current === 'dark' ? 'light' : 'dark')),
  }

  return (
    <ThemeModeContext.Provider value={value}>
      {/* Words antd writes itself, outside its locale pack: the name of a close button, and the icon of a Collapse header
          (the header already says whether it is open, so the icon is not read). */}
      <ConfigProvider
        collapse={{ expandIcon: ({ isActive }) => <RightOutlined aria-hidden rotate={isActive ? 90 : undefined} /> }}
        drawer={{ closable: { 'aria-label': t('app.common.dialog.close') } }}
        locale={antdLocaleOf(locale)}
        modal={{ closable: { 'aria-label': t('app.common.dialog.close') } }}
        theme={antdTheme}
      >
        {children}
      </ConfigProvider>
    </ThemeModeContext.Provider>
  )
}
