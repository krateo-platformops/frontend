// @vitest-environment jsdom
/**
 * WHERE A NOTIFICATION APPEARS FOLLOWS THE WINDOW: the top on a phone, the bottom left elsewhere, from one setting on the App (ToastHost).
 * The calls name no placement (toastSource.test.ts holds that), so the container the notification lands in is the proof.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { afterEach, describe, expect, it } from 'vitest'

import { layout } from '../../theme/tokens'

import ToastHost, { toastPlacement } from './ToastHost'

type MediaEvent = { matches: boolean; media: string }
type Subscription = { handler: (event: MediaEvent) => void; query: string; wasMatching: boolean }

/** A window.matchMedia that answers for the CURRENT width and tells its listeners when the width changes, like turning a phone. */
const controllableViewport = (initial: number) => {
  let width = initial
  const subscriptions = new Set<Subscription>()
  const holds = (query: string) => {
    const clauses = [...query.matchAll(/\((min|max)-width:\s*([\d.]+)px\)/g)]
    return clauses.length > 0 && clauses.every(([, side, px]) => (side === 'min' ? width >= Number(px) : width <= Number(px)))
  }
  const subscribe = (query: string, handler: Subscription['handler']) => {
    subscriptions.add({ handler, query, wasMatching: holds(query) })
  }
  const unsubscribe = (handler: Subscription['handler']) => {
    for (const subscription of subscriptions) {
      if (subscription.handler === handler) { subscriptions.delete(subscription) }
    }
  }
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      addEventListener: (_type: string, handler: Subscription['handler']) => { subscribe(query, handler) },
      addListener: (handler: Subscription['handler']) => { subscribe(query, handler) },
      dispatchEvent: () => false,
      get matches() { return holds(query) },
      media: query,
      onchange: null,
      removeEventListener: (_type: string, handler: Subscription['handler']) => { unsubscribe(handler) },
      removeListener: unsubscribe,
    }),
    writable: true,
  })
  return {
    resize: (next: number) => {
      width = next
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: next, writable: true })
      act(() => {
        for (const subscription of [...subscriptions]) {
          const now = holds(subscription.query)
          if (now === subscription.wasMatching) { continue }
          subscription.wasMatching = now
          subscription.handler({ matches: now, media: subscription.query })
        }
      })
    },
  }
}

const Probe = ({ text }: { text: string }) => {
  const { notification } = App.useApp()
  return <button onClick={() => notification.success({ description: text, title: 'Done' })} type='button'>go</button>
}

const placements = () => ['top', 'bottomLeft'].filter((placement) => document.querySelector(`.ant-notification-${placement}`) !== null)

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

describe('ToastHost', () => {
  it('maps a phone to the top and everything else to the bottom left', () => {
    expect([toastPlacement(true), toastPlacement(false)]).toEqual(['top', 'bottomLeft'])
  })

  it.each([[390, ['top']], [1240, ['bottomLeft']]])('a notification opened at %ipx lands in %j', async (width, expected) => {
    controllableViewport(width)
    render(<ToastHost><Probe text='short' /></ToastHost>)
    fireEvent.click(screen.getByText('go'))
    await screen.findByText('Done')
    expect(placements()).toEqual(expected)
    // On a phone it hangs under the header (layout.headerHeight + 8); on a wide screen no offset is set.
    expect(document.querySelector(`[style*="top: ${layout.headerHeight + 8}px"]`) !== null).toBe(width === 390)
  })

  it('CONTROL: without the setting a phone gets antd\'s own default (top right), so the cases above do measure the setting', async () => {
    controllableViewport(390)
    render(<App><Probe text='plain' /></App>)
    fireEvent.click(screen.getByText('go'))
    await screen.findByText('Done')
    expect(placements()).toEqual([])
    expect(document.querySelector('.ant-notification-topRight')).not.toBeNull()
  })

  it('follows a window that changes size while the page is open (turning the phone)', async () => {
    const viewport = controllableViewport(1240)
    render(<ToastHost><Probe text='wide' /></ToastHost>)
    fireEvent.click(screen.getByText('go'))
    await screen.findByText('Done')
    expect(placements()).toEqual(['bottomLeft'])
    viewport.resize(390)
    fireEvent.click(screen.getByText('go'))
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })
    expect(placements()).toContain('top')
    viewport.resize(1240)
    document.querySelectorAll('.ant-notification-notice-wrapper').forEach((node) => node.remove())
    fireEvent.click(screen.getByText('go'))
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)) })
    expect(placements()).toContain('bottomLeft')
  })
})
