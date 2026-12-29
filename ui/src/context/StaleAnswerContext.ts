/**
 * True while the widget drawing this subtree shows the answer of the PREVIOUS address selection: the one the
 * address names now is still being read (hooks/previousAnswer). Each WidgetRenderer provides its own value, so a
 * child that already has its new answer is not held by a parent that has not. Nothing that writes may run then.
 */
import { createContext, useContext } from 'react'

const StaleAnswerContext = createContext(false)

export const StaleAnswerProvider = StaleAnswerContext.Provider

export const useStaleAnswer = (): boolean => useContext(StaleAnswerContext)
