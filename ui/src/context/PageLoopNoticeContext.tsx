/**
 * One notice per page for the parts the read-loop guard stopped (hooks/useReadKeyGuard).
 *
 * A page with several stopped parts used to say so under each of them. Here a stopped widget REPORTS
 * itself to the page it is on and stays quiet, with its last good content; the page says it once, at
 * the top, with one "Try again" that lifts every stop at once. The provider sits in `PageRootProvider`,
 * so each page has a registry of its own. A widget with no page around it (a test, a standalone
 * render) gets `null` from `usePageLoopNotice` and keeps saying it under itself.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react'

import { LoopStoppedNote } from '../components/WidgetRenderer/LoopStoppedNote'
import { useTranslation } from '../i18n'

export type ReportStopped = (retry: () => void) => () => void

const PageLoopNoticeContext = createContext<ReportStopped | null>(null)

/** Reports a stopped widget to the page; the returned function withdraws the report. Null outside a page. */
export const usePageLoopNotice = (): ReportStopped | null => useContext(PageLoopNoticeContext)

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

export const PageLoopNoticeProvider = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation()
  const store = useMemo(() => {
    const retries = new Set<() => void>()
    const listeners = new Set<() => void>()
    let count = 0
    const emit = () => {
      count = retries.size
      listeners.forEach((listener) => { listener() })
    }
    const report: ReportStopped = (retry) => {
      retries.add(retry)
      emit()
      return () => {
        retries.delete(retry)
        emit()
      }
    }
    return {
      count: () => count,
      report,
      retryAll: () => {
        retries.forEach((retry) => { retry() })
      },
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => { listeners.delete(listener) }
      },
    }
  }, [])
  const stopped = useSyncExternalStore(store.subscribe, store.count) > 0
  const retryAll = useCallback(() => { store.retryAll() }, [store])
  return (
    <PageLoopNoticeContext.Provider value={store.report}>
      {stopped ? <LoopStoppedNote onRetry={retryAll} text={t('app.widgets.read-loop.page-stopped')} /> : null}
      {children}
    </PageLoopNoticeContext.Provider>
  )
}
