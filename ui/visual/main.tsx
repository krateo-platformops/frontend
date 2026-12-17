/**
 * THE HARNESS: one widget, rendered from its own example CR, in one theme. The URL picks it:
 *
 *   /visual/index.html?example=Button&doc=0&mode=dark
 *
 * `example` is the folder under src/examples/widgets; the component is resolved from the CR's own
 * `kind`, as the app does (the List folder holds `kind: Listy`).
 *
 * The fixtures are the examples that already ship with every widget
 * (src/examples/widgets/<Kind>/<Kind>.example.yaml), so a screenshot shows what a CR author is
 * told the widget looks like, and adding a widget example adds nothing here.
 *
 * `?fixture=<name>` draws a hand-built case instead. Fixtures are not listed here: each module `visual/<name>Fixture.tsx`
 * exports `fixtures` (see harness.ts), and this file collects them, so a new fixture adds a file and leaves this one alone.
 *
 * The providers are the app's, minus the backend: the theme provider is the real one (it emits the
 * CSS variables and the antd theme), config is a static object instead of a fetch, routing is in
 * memory, and queries do not retry, so a widget that tries the network settles fast and the same
 * way every run.
 */
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'
// The display role (page titles, the sign-in heading). Without it every title fell back to Inter
// here while the app drew it in Syne, and a change between the two faces could not be seen.
import '@fontsource/syne/400.css'
import '@fontsource/syne/500.css'
import '@fontsource/syne/600.css'
import '@fontsource/syne/700.css'
import '../index.css'
import '../src/widgets/load'

import { library } from '@fortawesome/fontawesome-svg-core'
import { fab } from '@fortawesome/free-brands-svg-icons'
import { far } from '@fortawesome/free-regular-svg-icons'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { App as AntdApp } from 'antd'
import { loadAll } from 'js-yaml'
import ReactDOM from 'react-dom/client'
import { MemoryRouter } from 'react-router'

import FiltersProvider from '../src/components/FiltesProvider'
import { ConfigContext } from '../src/context/ConfigContext'
import { RoutesProvider } from '../src/context/RoutesProvider'
import { ThemeModeProvider } from '../src/context/ThemeModeContext'
import { setLocale } from '../src/i18n/locale'
import type { WidgetProps } from '../src/types/Widget'
import { getWidgetModule } from '../src/widgets/registry'

import { config, type Fixtures, params } from './harness'

const examples = import.meta.glob<string>('../src/examples/widgets/*/*.example.yaml', { eager: true, import: 'default', query: '?raw' })

// The icon set App.tsx registers. Without it every widget with an icon was photographed without one.
library.add(fab, fas, far)

const folder = params.get('example') ?? ''
const doc = Number(params.get('doc') ?? 0)
const mode = params.get('mode') === 'dark' ? 'dark' : 'light'
/**
 * `fill`: the example fills the viewport's width instead of the fixed 720px column, so a spec can
 * set a phone-width viewport and check that a widget stays inside it (overviewBlocks.spec.ts).
 */
const fill = params.has('fill')

// ThemeModeProvider reads its initial mode from here; set it before the first render.
localStorage.setItem('krateo-theme-mode', mode)

type ExampleCR = { kind: string; spec: { resourcesRefs?: WidgetProps['resourcesRefs']; widgetData: unknown } }

const source = Object.entries(examples).find(([path]) => path.endsWith(`/${folder}/${folder}.example.yaml`))?.[1]
const example = source ? (loadAll(source) as ExampleCR[]).filter(Boolean)[doc] : undefined
const Component = example ? getWidgetModule(example.kind)?.component : undefined

/**
 * `?fixture=…`: the two headers with every slot filled, full width, so layout.spec.ts can measure
 * P26 in a real browser — status and actions centred on the title and subtitle together, on the
 * trailing edge, one row, never stacked.
 */
const fixture = params.get('fixture')
const modules = import.meta.glob<{ fixtures?: Fixtures; followsLang?: string[]; pageFixtures?: string[] }>('./*Fixture.tsx', { eager: true })
const fixtures = Object.values(modules).reduce<Fixtures>((all, one) => ({ ...all, ...one.fixtures }), {})
const PAGE_FIXTURES = new Set(Object.values(modules).flatMap((one) => one.pageFixtures ?? []))
const FOLLOWS_LANG = new Set(Object.values(modules).flatMap((one) => one.followsLang ?? []))

const missing = <pre data-testid='missing'>{`no renderable example ${doc} in ${folder}`}</pre>
const widget = Component && example
  ? <Component resourcesRefs={example.spec.resourcesRefs ?? { items: [] }} uid={`visual-${folder}-${doc}`} widget={example as never} widgetData={example.spec.widgetData} />
  : missing
const body = fixture && fixtures[fixture] ? fixtures[fixture](params) : widget
// A page fixture fills the viewport, as the app's own `.app` does (App.module.css).
const isPageFixture = !!fixture && PAGE_FIXTURES.has(fixture)

// The fixtures that write catalog words and dates follow `lang` (a module's `followsLang`).
if (fixture && FOLLOWS_LANG.has(fixture) && params.get('lang') === 'it') { await setLocale('it') }

const root = ReactDOM.createRoot(document.getElementById('root')!)

root.render(
  <ThemeModeProvider>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ConfigContext.Provider value={{ config, isLoading: false, refetch: (() => Promise.resolve(undefined)) as never }}>
        <RoutesProvider>
          <MemoryRouter>
            <AntdApp style={isPageFixture ? { height: '100%' } : undefined}>
              <FiltersProvider>
                <div
                  data-testid='case'
                  style={isPageFixture
                    ? { height: '100%', width: '100%' }
                    : { background: 'var(--background-color)', boxSizing: 'border-box', padding: 'var(--spacing-md)', width: fixture || fill ? '100%' : 720 }}
                >
                  {body}
                </div>
              </FiltersProvider>
            </AntdApp>
          </MemoryRouter>
        </RoutesProvider>
      </ConfigContext.Provider>
    </QueryClientProvider>
  </ThemeModeProvider>,
)
