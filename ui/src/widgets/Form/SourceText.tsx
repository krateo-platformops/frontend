import { useLayoutEffect, useRef, useState } from 'react'

import { useTranslation } from '../../i18n'
import { paragraphsOf } from '../../utils/sourcePick'

import styles from './Form.module.css'

/**
 * A LONG text that came from a public source (a checkbox's `fromPick`), open above the box it belongs to: never folded away.
 * Its own scroll area from a bounded height, reachable with the keyboard (tabindex 0) and read by a screen reader before the
 * box (a labelled region, which the checkbox names as its description). An empty line starts a paragraph, a single line break
 * stays a line break, and nothing else of the text is changed; it is drawn as plain text, never as markup. The line that says
 * it scrolls is shown only when it really does.
 */
export const SourceText = ({ id, language, text }: { id: string; language: string; text: string }): React.ReactNode => {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const [scrolls, setScrolls] = useState(false)
  useLayoutEffect(() => {
    const element = box.current
    if (element) { setScrolls(element.scrollHeight > element.clientHeight + 1) }
  }, [text])
  return (
    <div className={styles.sourceText}>
      <div
        aria-label={t('app.widgets.form.text-region-label')}
        className={styles.sourceTextBox}
        id={id}
        lang={language}
        ref={box}
        role='region'
        tabIndex={0}
      >
        {paragraphsOf(text).map((paragraph, index) => <p className={styles.sourceTextParagraph} key={index}>{paragraph}</p>)}
      </div>
      {scrolls ? <div className={styles.sourceTextHint}>{t('app.widgets.form.text-scroll-hint')}</div> : null}
    </div>
  )
}
