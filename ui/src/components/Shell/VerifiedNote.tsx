import { useIsFetching } from '@tanstack/react-query'
import { Alert } from 'antd'
import { useEffect, useState } from 'react'

import { useTranslation } from '../../i18n'
import { PAGE_READY_CAP_MS } from '../../otel/pageReady'
import { clearResume, useResumeRequest } from '../../stepup/stepUpPending'
import { takeVerifiedNote } from '../../stepup/verifiedNote'

import styles from './Shell.module.css'

/** Every widget read is cached under this key's prefix (`useWidgetQuery`). */
const WIDGET_READS = ['widgets'] as const
/** The page has finished loading when no widget read was in flight for this long: a page resolved by one read mounts widgets that start theirs. */
const SETTLED_MS = 1000

/**
 * After a verification by full page, above the page until the person closes it; nothing was sent.
 *
 * Nothing reopens by itself: read once when the shell mounts (stepup/verifiedNote.ts). Or something is to reopen and its widget is not on the
 * page (it stood in a window, which leaving the page closed): the note goes when the widget appears and the confirmation opens after all.
 */
const VerifiedNote = () => {
  const { t } = useTranslation()
  const [after, setAfter] = useState(takeVerifiedNote)
  const waiting = useResumeRequest()
  const loading = useIsFetching({ queryKey: WIDGET_READS }) > 0
  const [overdue, setOverdue] = useState<typeof waiting>(null)
  // The page is there and the widget is not. While it loads nothing is said, or the note would come and go on a slow page.
  useEffect(() => {
    if (waiting === null || loading) { return undefined }
    const timer = setTimeout(() => { setOverdue(waiting) }, SETTLED_MS)

    return () => { clearTimeout(timer) }
  }, [waiting, loading])
  // A read that never ends must not leave the person with nothing: the same cap as the one that measures a page's loading.
  useEffect(() => {
    if (waiting === null) { return undefined }
    const timer = setTimeout(() => { setOverdue(waiting) }, PAGE_READY_CAP_MS)

    return () => { clearTimeout(timer) }
  }, [waiting])

  const unopened = waiting !== null && overdue === waiting
  if (after === null && !unopened) { return null }
  return (
    <Alert
      className={styles.signedInNote}
      closable
      onClose={() => {
        setAfter(null)
        if (unopened) { clearResume() }
      }}
      role='status'
      showIcon
      title={t(after === 'form' ? 'app.stepup.back.form' : 'app.stepup.back.again')}
      type='info'
    />
  )
}

export default VerifiedNote
