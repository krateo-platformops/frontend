/**
 * Under a publish's status message in the rail: the four stages with their state, the later ones waiting.
 * The same reading (usePublishStages) and the same drawing (PublishStageList) as the builder's page.
 */
import PublishStageList from '../../builders/host/PublishStageList'
import { usePublishStages } from '../../builders/host/usePublishStages'

const RailPublishStages = ({ claim, delays }: { claim: { namespace: string; publishName: string }; delays?: { first: number; max: number } }) => {
  const read = usePublishStages(claim, false, delays)
  return read ? <PublishStageList brief stages={read.stages} /> : null
}

export default RailPublishStages
