import Progress, { type ProgressWidgetData } from '../src/widgets/Progress/Progress'

import type { Fixtures } from './harness'

/** `?fixture=progress-segments`: a segmented line with its legend, and the plain line above it for comparison. */
export const progressSegments = () => (
  <>
    <div style={{ marginBottom: 24 }}>
      <Progress resourcesRefs={{ items: [] }} uid='plain' widgetData={{ allowedResources: [], percent: 86 } as unknown as ProgressWidgetData} />
    </div>
    <Progress
      resourcesRefs={{ items: [] }}
      uid='segments'
      widgetData={{
        allowedResources: [],
        segments: [
          { color: 'green', label: '6 Ready', percent: 66.7 },
          { color: 'orange', label: '2 Converging', percent: 22.2 },
          { color: 'red', label: '1 Failed', percent: 11.1 },
        ],
      } as unknown as ProgressWidgetData}
    />
  </>
)

export const fixtures: Fixtures = { 'progress-segments': progressSegments }
