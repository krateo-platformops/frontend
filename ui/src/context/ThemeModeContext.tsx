import { ConfigProvider } from 'antd'
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { antdLocaleOf, useLocale } from '../i18n/locale'
import { cssVariables, getAntdTheme, type ThemeMode } from '../theme/tokens'

const STORAGE_KEY = 'krateo-theme-mode'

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
  /** The tenant Theme's primary colour; undefined = the default brand. Set by the Theme widget. */
  setPrimary: (primary: string | undefined) => void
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
  const [primary, setPrimary] = useState<string | undefined>(undefined)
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
    setMode,
    setPrimary,
    toggle: () => setMode((current) => (current === 'dark' ? 'light' : 'dark')),
  }

  return (
    <ThemeModeContext.Provider value={value}>
      <ConfigProvider locale={antdLocaleOf(locale)} theme={getAntdTheme(mode, primary)}>
        {children}
      </ConfigProvider>
    </ThemeModeContext.Provider>
  )
}
