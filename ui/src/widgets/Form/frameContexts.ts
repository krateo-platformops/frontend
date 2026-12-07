import { createContext } from 'react'

/** True inside the schema form's frame (SchemaForm): its fields take the frame's placeholders and hints. */
export const FramedContext = createContext(false)

/** Where the frame's "Show keys" toggle goes: the form header's tools slot, if the Form drew one. */
export const HeaderToolsContext = createContext<HTMLElement | null>(null)

/** The frame reports the labels of the required fields still empty, for the action bar's summary. */
export const RequiredLeftContext = createContext<(labels: string[]) => void>(() => undefined)
