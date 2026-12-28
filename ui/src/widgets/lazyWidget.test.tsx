// @vitest-environment jsdom
/**
 * A code-split widget must not wait on React's placeholder throttle.
 *
 * MEASURED (snowplow's bench, 477 first visits to /compositions): the last request answered after about 200 ms and the last skeleton went
 * after about 570 ms, 304 ms at the fastest 5%. The charts were `lazy()` under a Suspense boundary, and React shows newly ready content
 * of a suspended boundary only 300 ms after the last placeholder it showed (react-dom FALLBACK_THROTTLE_MS). The first two tests
 * reproduce that outside the app: a module that is there after 20 ms, drawn through `lazy()` + Suspense (control: the wait is there) and
 * through lazyWidget (it is not). They run on real timers and outside `act()`: inside act React flushes fallbacks at once and the throttle
 * does not exist, which is why a test written with act proves nothing about it.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { render, screen } from '@testing-library/react'
import { Component, type ComponentType, lazy, type ReactNode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'

import { lazyWidget } from './lazyWidget'
import { getWidgetModule, preloadWidgetForResource, registerWidget } from './registry'

const delay = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms) })
const Ready = () => <div>ready</div>
const loadReady = (afterMs: number) => () => delay(afterMs).then(() => ({ default: Ready }))

/** Resolves with the milliseconds since the call once `text` is on screen (polled on real timers, outside act), or Infinity. */
const visibleAfter = (text: string, limitMs = 1000): Promise<number> => new Promise((resolve) => {
  const start = performance.now()
  const poll = setInterval(() => {
    const elapsed = performance.now() - start
    if (screen.queryByText(text)) {
      clearInterval(poll)
      resolve(elapsed)
    } else if (elapsed > limitMs) {
      clearInterval(poll)
      resolve(Number.POSITIVE_INFINITY)
    }
  }, 5)
})

describe('React placeholder throttle', () => {
  it('CONTROL: lazy() under Suspense shows a module that was ready after 20 ms only about 300 ms in', async () => {
    const Lazy = lazy(loadReady(20))
    render(<Suspense fallback={<div>loading</div>}><Lazy /></Suspense>)
    expect(await visibleAfter('ready')).toBeGreaterThan(250)
  })

  it('lazyWidget shows the same module right after it is ready, the skeleton before', async () => {
    const Lazy = lazyWidget(loadReady(20))
    render(<Lazy />)
    expect(document.querySelector('[data-widget-renderer]')).toBeTruthy()
    expect(await visibleAfter('ready')).toBeLessThan(100)
  })
})

describe('lazyWidget', () => {
  it('draws a module already loaded on the very first render, with no skeleton', async () => {
    const Lazy = lazyWidget(loadReady(0))
    Lazy.preload()
    await delay(10)
    render(<Lazy />)
    expect(screen.getByText('ready')).toBeTruthy()
  })

  it('preload fetches the module once and renders nothing', async () => {
    let calls = 0
    const Lazy = lazyWidget(() => {
      calls += 1
      return loadReady(0)()
    })
    Lazy.preload()
    Lazy.preload()
    await delay(10)
    render(<Lazy />)
    expect(calls).toBe(1)
  })

  it('a failed load reaches the error boundary as the same error, so the stale-build reload still sees it', async () => {
    const boom = new TypeError('Failed to fetch dynamically imported module: https://p/assets/BarChart-abc.js')
    const Lazy = lazyWidget<object>(() => delay(5).then(() => { throw boom }))
    let caught: unknown
    class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
      state = { failed: false }
      static getDerivedStateFromError() { return { failed: true } }
      componentDidCatch(error: unknown) { caught = error }
      render() { return this.state.failed ? <div>failed</div> : this.props.children }
    }
    render(<Boundary><Lazy /></Boundary>)
    await visibleAfter('failed')
    expect(caught).toBe(boom)
  })
})

describe('lazyWidget races and failures', () => {
  it('a module that arrives between the first render and its effect is drawn, not left behind a skeleton', async () => {
    const Lazy = lazyWidget(loadReady(0))
    Lazy.preload()
    // Outside act(), React runs the passive effect from the scheduler, a macrotask after the commit: the module's microtask lands first.
    // (Inside act the effect is flushed synchronously and this moment cannot happen.)
    const flags = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    const before = flags.IS_REACT_ACT_ENVIRONMENT
    flags.IS_REACT_ACT_ENVIRONMENT = false
    const host = document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    try {
      root.render(<Lazy />)
      expect(await visibleAfter('ready', 300)).toBeLessThan(300)
    } finally {
      root.unmount()
      flags.IS_REACT_ACT_ENVIRONMENT = before
    }
  })

  it('a failed PRELOAD is not kept: the first mount tries again and draws', async () => {
    let calls = 0
    const Lazy = lazyWidget<object>(() => {
      calls += 1
      return calls === 1 ? Promise.reject<{ default: ComponentType<object> }>(new TypeError('Failed to fetch dynamically imported module: u')) : loadReady(0)()
    })
    Lazy.preload()
    await delay(10)
    render(<Lazy />)
    expect(await visibleAfter('ready', 300)).toBeLessThan(300)
    expect(calls).toBe(2)
  })

  it('a failed load that a mount asked for is thrown to the boundary, asked for once', async () => {
    let calls = 0
    const Lazy = lazyWidget<object>(() => {
      calls += 1
      return Promise.reject(new TypeError('Failed to fetch dynamically imported module: u'))
    })
    class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
      state = { failed: false }
      static getDerivedStateFromError() { return { failed: true } }
      render() { return this.state.failed ? <div>failed</div> : this.props.children }
    }
    render(<Boundary><Lazy /></Boundary>)
    expect(await visibleAfter('failed', 300)).toBeLessThan(300)
    expect(calls).toBe(1)
  })

  it('a failed load is not remembered: the next mount asks for the module again and draws it', async () => {
    let calls = 0
    const Lazy = lazyWidget<object>(() => {
      calls += 1
      return calls === 1 ? Promise.reject<{ default: ComponentType<object> }>(new TypeError('Failed to fetch dynamically imported module: u')) : loadReady(0)()
    })
    class Retrying extends Component<{ children: ReactNode }, { failed: boolean }> {
      state = { failed: false }
      static getDerivedStateFromError() { return { failed: true } }
      render() { return this.state.failed ? <button onClick={() => { this.setState({ failed: false }) }} type='button'>failed</button> : this.props.children }
    }
    render(<Retrying><Lazy /></Retrying>)
    await visibleAfter('failed', 300)
    screen.getByText('failed').click()
    expect(await visibleAfter('ready', 300)).toBeLessThan(300)
    expect(calls).toBe(2)
  })

  it('a file the page is already reloading for leaves the skeleton up: no error card flashes before the reload', async () => {
    // The stale-build listener stops the preload error when it reloads, and the bundler's import then answers nothing.
    const Lazy = lazyWidget<object>(() => delay(5).then(() => undefined as unknown as { default: ComponentType<object> }))
    let failed = false
    class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
      state = { failed: false }
      static getDerivedStateFromError() { return { failed: true } }
      componentDidCatch() { failed = true }
      render() { return this.state.failed ? <div>failed</div> : this.props.children }
    }
    render(<Boundary><Lazy /></Boundary>)
    await delay(60)
    expect(failed).toBe(false)
    expect(document.querySelector('[data-widget-renderer]')).toBeTruthy()
  })

  it('a mount that joins a preload which then fails asks once more', async () => {
    let calls = 0
    const Lazy = lazyWidget<object>(() => {
      calls += 1
      return calls === 1 ? delay(20).then(() => { throw new TypeError('Failed to fetch dynamically imported module: u') }) : loadReady(0)()
    })
    Lazy.preload()
    render(<Lazy />)
    expect(await visibleAfter('ready', 400)).toBeLessThan(400)
    expect(calls).toBe(2)
  })
})

describe('preloadWidgetForResource', () => {
  it('starts the code of the widget a /call?resource=<plural> names, and of no other', () => {
    const started: string[] = []
    registerWidget({ component: Ready, kind: 'ProbeChart', preload: () => { started.push('probe') } })
    registerWidget({ component: Ready, kind: 'ProbeOther' })
    preloadWidgetForResource('probecharts')
    preloadWidgetForResource('probeothers')
    preloadWidgetForResource('')
    expect(started).toEqual(['probe'])
    expect(getWidgetModule('ProbeChart')).toBeTruthy()
  })
})

describe('no widget suspends', () => {
  it('no widget index uses lazy(): a suspended boundary costs 300 ms however early the code is there', () => {
    const offenders = readdirSync(__dirname, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .flatMap((entry) => readdirSync(join(__dirname, entry.name)).filter((file) => /^index\.tsx?$/.test(file)).map((file) => join(__dirname, entry.name, file)))
      .filter((file) => /\blazy\(/.test(readFileSync(file, 'utf8')))
    expect(offenders).toEqual([])
  })

  it.each(['PieChart', 'LineChart', 'BarChart'])('%s is a lazyWidget with a preload', async (kind) => {
    const module = await import(`./${kind}/index`) as { default: { kind: string; preload?: () => void } }
    expect(module.default.kind).toBe(kind)
    expect(typeof module.default.preload).toBe('function')
  })
})
