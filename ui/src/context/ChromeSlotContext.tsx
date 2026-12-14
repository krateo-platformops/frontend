import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'

/**
 * THE WIDGET IS IN A SMALL CHROME SLOT (the sider's brand header, the header's context slot, a
 * Layout's header or footer).
 *
 * Those slots are a line or two tall. The full failure card (a 72px icon, a title, a sentence and a
 * button) does not fit them: it overflowed onto the sidebar and the page and repeated, once per
 * slot, what the page body already says in full. A widget rendered below this provider shows its
 * failure as one compact line (WidgetStates, `WidgetSlotNotice`) that stays inside its own box.
 *
 * A context rather than a prop on the renderer, because the slot's widget is usually a container
 * (a Row, a Flex) whose own children are the ones that fail: they are in the slot too.
 */
const ChromeSlotContext = createContext(false)

export const ChromeSlotProvider = ({ children }: { children: ReactNode }) => (
  <ChromeSlotContext.Provider value>{children}</ChromeSlotContext.Provider>
)

export const useInChromeSlot = (): boolean => useContext(ChromeSlotContext)
