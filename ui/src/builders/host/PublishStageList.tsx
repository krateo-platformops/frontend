/**
 * The four stages of a publish (claim, repository, files, change request), drawn one way for the builder's
 * answer and for the assistant's rail. `brief` is the rail's form: the four names with their state, one under
 * the other, without the sentences (the rail's own message already says where the publish is and why).
 */
import type { PublishStage } from '../../components/Agentiko/builderPublishStatus'
import Steps from '../../widgets/Steps/Steps'

import styles from './PublishedAlert.module.css'

export const PublishStageList = ({ brief = false, stages }: { brief?: boolean; stages: PublishStage[] }) => (
  <div className={styles.stages} data-testid='builder-publish-stages'>
    <Steps
      resourcesRefs={{ items: [] }}
      uid='builder-publish-stages'
      widgetData={{
        items: stages.map(({ description, status, title }) => ({ ...(description && !brief ? { description } : {}), status, title })),
        ...(brief ? { orientation: 'vertical' as const } : {}),
      }}
    />
  </div>
)

export default PublishStageList
