import type { Locale } from '../i18n'

import styles from './StartLoading.module.css'
import { startLanguage, startText } from './startPage'

/**
 * "Loading the portal…": what stands on the screen from index.html's own first text until the portal is drawn. The same drawing as there, so
 * nothing moves when the program takes over. `language` is for a caller that knows the person's.
 */
export const StartLoading = ({ language = startLanguage() }: { language?: Locale }) => (
  <div className={styles.page} lang={language}>
    <svg aria-hidden className={styles.spin} fill='currentColor' viewBox='0 0 32 32'>
      <circle cx='28.00' cy='16.00' opacity='0.3' r='2.6' />
      <circle cx='24.49' cy='24.49' opacity='0.4' r='2.6' />
      <circle cx='16.00' cy='28.00' opacity='0.5' r='2.6' />
      <circle cx='7.51' cy='24.49' opacity='0.6' r='2.6' />
      <circle cx='4.00' cy='16.00' opacity='0.7' r='2.6' />
      <circle cx='7.51' cy='7.51' opacity='0.8' r='2.6' />
      <circle cx='16.00' cy='4.00' opacity='0.9' r='2.6' />
      <circle cx='24.49' cy='7.51' opacity='1.0' r='2.6' />
    </svg>
    <div role='status'>{startText('app.shell.start.loading', language)}</div>
  </div>
)
