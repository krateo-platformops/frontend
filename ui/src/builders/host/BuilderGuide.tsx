/**
 * THE BUILDER'S GUIDE — how a page, a blueprint or a controller gets built, above its canvas.
 *
 * The Builder carries it (`spec.guide`: a title and its steps), so whoever can read the Builder, which
 * is whoever can open this page, reads its guide: no second object, no grant of its own, no read of its
 * own. The steps used to sit on the builder's own page (/portal-builder's "How a page gets built"),
 * read once and then scrolled past on every visit.
 *
 * - A Builder with no guide has none: nothing is drawn.
 * - "Hide guide" puts it away for this Builder, in this browser (localStorage, best effort: a storage
 *   that throws or is empty only means the guide shows), and "Show how it gets built" brings it back.
 */
import { Button, Card, Typography } from 'antd'
import { useState } from 'react'

import { useTranslation } from '../../i18n'
import Steps from '../../widgets/Steps/Steps'
import type { BuilderGuideSpec } from '../builderSpec'
import { guideTexts } from '../builderText'

import styles from './BuilderGuide.module.css'

/** The localStorage key that remembers a Builder's guide was hidden. */
export const guideHiddenKey = (builderName: string): string => `krateo.builder-guide.hidden.${builderName}`

const readHidden = (builderName: string): boolean => {
  try {
    return window.localStorage.getItem(guideHiddenKey(builderName)) === 'true'
  } catch {
    return false
  }
}

const writeHidden = (builderName: string, hidden: boolean): void => {
  try {
    if (hidden) {
      window.localStorage.setItem(guideHiddenKey(builderName), 'true')
    } else {
      window.localStorage.removeItem(guideHiddenKey(builderName))
    }
  } catch {
    // Not remembered: the guide shows again on the next visit, which is the safe side.
  }
}

export const BuilderGuide = ({ builderName, guide }: { builderName: string; guide?: BuilderGuideSpec }) => {
  // BuilderHost draws this, not WidgetRenderer: subscribe, so a language change redraws it in place.
  const { t } = useTranslation()
  const [hidden, setHidden] = useState(() => readHidden(builderName))
  if (!guide) {
    return null
  }
  const shown = guideTexts(guide)
  const toggle = (next: boolean) => {
    writeHidden(builderName, next)
    setHidden(next)
  }
  if (hidden) {
    return (
      <div className={styles.shown}>
        <Button onClick={() => toggle(false)} size='small' type='link'>{t('app.builder.host.guide-show')}</Button>
      </div>
    )
  }
  return (
    <section aria-label={t('app.builder.host.guide-aria')} className={styles.guide}>
      <Card
        extra={<Button onClick={() => toggle(true)} size='small' type='link'>{t('app.builder.host.guide-hide')}</Button>}
        size='small'
        title={<span className={styles.title}>{shown.title}</span>}
      >
        <Steps
          resourcesRefs={{ items: [] }}
          uid={`${builderName}-guide`}
          widgetData={{
            // A guide cannot know where the reader is: every step is "not started", none is now. The widget
            // writes the number ("Step 1") and chooses across or down by the room it has.
            items: shown.steps.map((step) => ({ ...step, status: 'wait' as const })),
          }}
        />
        {/* The one-draft-per-thread rule, said here instead of after a Start is refused. */}
        <Typography.Paragraph className={styles.rule} data-testid='builder-guide-rule' type='secondary'>{t('app.builder.host.guide-rule')}</Typography.Paragraph>
      </Card>
    </section>
  )
}

export default BuilderGuide
