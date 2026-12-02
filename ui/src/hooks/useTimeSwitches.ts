import { useEffect, useMemo, useState } from 'react'

import { nowMs, scheduleAt } from '../utils/clock'
import { resolveTimeSwitches } from '../utils/timeSwitch'

/**
 * A tree (a widget's data) with its time switches written for the page's clock (utils/timeSwitch), and
 * written AGAIN at each instant one of them changes (utils/clock): a Tag turns from blue to gray when the
 * trial ends, with the page left open. Nothing runs between those instants, and a tree with no switch is
 * returned as it came, with no timer.
 */
export const useTimeSwitches = <T>(tree: T): T => {
  const [tick, setTick] = useState(0)
  // `tick` is no input of the resolution, it is what asks for it again at an instant.
  const resolved = useMemo(() => resolveTimeSwitches(tree, { now: nowMs() }), [tree, tick])
  const { nextAt } = resolved
  useEffect(() => {
    if (nextAt === null) { return undefined }
    return scheduleAt(nextAt, () => { setTick((value) => value + 1) })
  }, [nextAt, tick])
  return resolved.value
}
