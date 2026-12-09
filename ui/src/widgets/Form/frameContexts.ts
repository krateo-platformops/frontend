import { createContext } from 'react'

import type { ChangeRow } from './changeModel'

/** True inside the schema form's frame (SchemaForm): its fields take the frame's placeholders and hints. */
export const FramedContext = createContext(false)

/** Where the frame's "Show keys" toggle goes: the form header's tools slot, if the Form drew one. */
export const HeaderToolsContext = createContext<HTMLElement | null>(null)

/** The frame reports the labels of the required fields still empty, for the action bar's summary. */
/** What the frame tells the action bar beside the required fields: how many settings differ from their defaults, and whether every required field holds a value. */
export interface FrameSummary { allRequiredFilled: boolean; changed: number }

export const FrameSummaryContext = createContext<(summary: FrameSummary) => void>(() => undefined)

export const RequiredLeftContext = createContext<(labels: string[]) => void>(() => undefined)

/** What the form holds against what it opened with, for a form in a drawer (changeModel.ts): the section says how many values in it changed. Empty elsewhere. */
export const ChangeRowsContext = createContext<readonly ChangeRow[]>([])
