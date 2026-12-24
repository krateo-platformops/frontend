import { createContext } from 'react'

/**
 * True for a widget drawn inside the header's "…" menu (the Dropdown widget's panel). A Button there writes why it is locked as text
 * under its label, tied to the entry, as a row menu does: on a phone nothing can be hovered, so a reason that lives only in a tooltip
 * is never read. Everywhere else it stays false and a Button keeps its tooltip.
 */
export const InMenuContext = createContext(false)
