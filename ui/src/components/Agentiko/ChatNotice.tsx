import styles from './AgentikoRail.module.css'

/**
 * The install's own notice above the chat's message box (`config.agentikoNotice`), drawn like the credit notice's quiet tone:
 * the same box, an info mark, no title. The text is drawn as text, never as markup.
 */
export const ChatNotice = ({ text }: { text: string }) => (
  <div className={`${styles.apCredit} ${styles.apCreditBlue}`} data-testid='agentiko-chat-notice' role='note'>
    <span aria-hidden='true' className={styles.apCreditIc}>i</span>
    <div>{text}</div>
  </div>
)
