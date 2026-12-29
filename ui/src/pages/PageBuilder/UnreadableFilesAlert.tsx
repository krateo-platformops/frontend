import { Alert, Button } from 'antd'
import { useState } from 'react'

import { readPageDraft, type UnreadableFile } from '../../components/Agentiko/pageDraft'
import { useTranslation } from '../../i18n'

/** How many names the notice shows before it says how many more there are. */
const SHOWN = 8

/** The files of a page draft the builder could not read, each with its reason. Nothing when it read them all. */
const UnreadableFilesAlert = ({ files }: { files: Record<string, string> }) => {
  const { t } = useTranslation()
  const [all, setAll] = useState(false)
  const { unreadable } = readPageDraft(files)
  const more = unreadable.length - SHOWN
  if (!unreadable.length) { return null }

  const sentence = (each: UnreadableFile) => {
    if (each.why === 'yaml') {
      return each.line ? t('app.page.unreadable.yaml', { file: each.file, line: each.line }) : t('app.page.unreadable.yaml-no-line', { file: each.file })
    }
    return each.why === 'helm' ? t('app.page.unreadable.helm', { file: each.file }) : t('app.page.unreadable.not-widget', { file: each.file })
  }

  return (
    <Alert
      description={(
        <>
          <div>{t('app.page.unreadable.text', { count: unreadable.length })}</div>
          {/* Its own scroll: thirty names must not push the builder off the screen. */}
          <ul style={{ margin: 0, maxHeight: '8lh', overflowWrap: 'anywhere', overflowY: 'auto', paddingInlineStart: 'var(--spacing-md)' }}>
            {(all ? unreadable : unreadable.slice(0, SHOWN)).map((each) => <li key={each.file}>{sentence(each)}</li>)}
          </ul>
          {more > 0 ? (
            <Button aria-expanded={all} onClick={() => setAll(!all)} style={{ height: 'auto', padding: 0 }} type='link'>
              {all ? t('app.page.unreadable.fewer') : t('app.page.unreadable.more', { count: more })}
            </Button>
          ) : null}
        </>
      )}
      showIcon
      title={t('app.page.unreadable.title', { count: unreadable.length })}
      type='warning'
    />
  )
}

export default UnreadableFilesAlert
