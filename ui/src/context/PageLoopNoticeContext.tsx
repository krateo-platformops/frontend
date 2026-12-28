/**
 * One notice per page for the parts the read-loop guard stopped (hooks/useReadKeyGuard).
 *
 * A page with several stopped parts used to say so under each of them. Here a stopped widget REPORTS
 * itself to the page it is on and stays quiet, with its last good content; the page says it once, with
 * one "Try again" that lifts every stop at once. The provider sits in `PageRootProvider`, so each page
 * has a registry of its own.
 *
 * Where it is said: under the page's title, by the first PageHeader that claims the slot
 * (`usePageNoticeSlot`); a page with no PageHeader gets it at the top. A widget with no page around
 * it (a test, a standalone render) gets `null` from `usePageLoopNotice` and keeps saying it under itself.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useId, useMemo, useRef, useSyncExternalStore } from 'react'

import { LoopStoppedNote } from '../components/WidgetRenderer/LoopStoppedNote'
import { useTranslation } from '../i18n'

export type ReportStopped = (retry: () => void) => () => void

interface Snapshot { readonly count: number; readonly slot: string | null }

interface PageNoticeStore {
  readonly claim: (id: string) => () => void
  readonly report: ReportStopped
  readonly retryAll: () => void
  readonly snapshot: () => Snapshot
  readonly subscribe: (listener: () => void) => () => void
}

const PageLoopNoticeContext = createContext<PageNoticeStore | null>(null)

// What a page with no provider reads: nothing stopped, no slot. Above the hooks that use them.
const NO_SUBSCRIBE = () => () => undefined
const EMPTY: Snapshot = { count: 0, slot: null }
const NO_SNAPSHOT = () => EMPTY

/** Reports a stopped widget to the page; the returned function withdraws the report. Null outside a page. */
export const usePageLoopNotice = (): ReportStopped | null => useContext(PageLoopNoticeContext)?.report ?? null

/** While `stopped`, the widget is counted in the page's one notice. Returns whether a page notice speaks for it. */
export const useReportStopped = (stopped: boolean, retry: () => void): boolean => {
  const report = usePageLoopNotice()
  const retryRef = useRef(retry)
  retryRef.current = retry
  useEffect(() => {
    if (!report || !stopped) { return undefined }
    return report(() => { retryRef.current() })
  }, [report, stopped])
  return !!report
}

/** The notice itself, for the page title's slot. */
export const PageLoopNotice = () => {
  const { t } = useTranslation()
  const store = useContext(PageLoopNoticeContext)
  const stopped = useSyncExternalStore(store?.subscribe ?? NO_SUBSCRIBE, store?.snapshot ?? NO_SNAPSHOT).count > 0
  const retryAll = useCallback(() => { store?.retryAll() }, [store])
  if (!store || !stopped) { return null }
  return <LoopStoppedNote onRetry={retryAll} text={t('app.widgets.read-loop.page-text')} title={t('app.widgets.read-loop.page-title')} />
}

/**
 * The page's title claims the slot for the notice: true for the first header on the page that asks, and only then
 * does it draw the notice. (A page's other headers, a section's own, do not.)
 */
export const usePageNoticeSlot = (): boolean => {
  const store = useContext(PageLoopNoticeContext)
  const id = useId()
  useEffect(() => store?.claim(id), [id, store])
  const owner = useSyncExternalStore(store?.subscribe ?? NO_SUBSCRIBE, store?.snapshot ?? NO_SNAPSHOT).slot
  return owner === id
}

export const PageLoopNoticeProvider = ({ children }: { children: ReactNode }) => {
  const store = useMemo<PageNoticeStore>(() => {
    const retries = new Set<() => void>()
    const claims: string[] = []
    const listeners = new Set<() => void>()
    let snapshot: Snapshot = EMPTY
    const emit = () => {
      snapshot = { count: retries.size, slot: claims[0] ?? null }
      listeners.forEach((listener) => { listener() })
    }
    return {
      claim: (id) => {
        claims.push(id)
        emit()
        return () => {
          claims.splice(claims.indexOf(id), 1)
          emit()
        }
      },
      report: (retry) => {
        retries.add(retry)
        emit()
        return () => {
          retries.delete(retry)
          emit()
        }
      },
      retryAll: () => {
        retries.forEach((retry) => { retry() })
      },
      snapshot: () => snapshot,
      subscribe: (listener) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    }
  }, [])
  const { count, slot } = useSyncExternalStore(store.subscribe, store.snapshot)
  return (
    <PageLoopNoticeContext.Provider value={store}>
      {count > 0 && slot === null ? <PageLoopNotice /> : null}
      {children}
    </PageLoopNoticeContext.Provider>
  )
}
