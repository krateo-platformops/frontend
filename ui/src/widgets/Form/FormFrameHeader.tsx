import { Typography } from 'antd'

import styles from './Form.module.css'
import { FormHeading } from './FormHeading'

/**
 * The header of a form with a frame: an eyebrow ("New · <what>"), the form's title and a subtitle,
 * each only where the form or its schema says it, and a slot at the right for the frame's "Show keys".
 */
export const FormFrameHeader = ({ eyebrow, heading, setSlot, subtitle }: { eyebrow: string | undefined; heading: string; setSlot: (slot: HTMLElement | null) => void; subtitle: string | undefined }): React.ReactNode => (
  <div className={styles.frameHead} data-form-header>
    <div className={styles.frameHeadText}>
      {eyebrow ? <Typography.Text className={styles.eyebrow} type='secondary'>{eyebrow}</Typography.Text> : null}
      {heading ? <FormHeading brand={false} title={heading} /> : null}
      {subtitle ? <Typography.Paragraph className={styles.subtitle} type='secondary'>{subtitle}</Typography.Paragraph> : null}
    </div>
    <div className={styles.frameTools} ref={setSlot} />
  </div>
)
