import { noop } from 'lodash'
import { createContext, useContext } from 'react'

export type DrawerData = {
  extra?: React.ReactNode
  /** The drawer draws a footer for its content to fill: the content portals into `footerSlot`. */
  footer?: boolean
  /** A small label beside the title, e.g. "Review changes". */
  tag?: string | undefined
  title?: string
}

type DrawerContextValue = {
  /** Closes the drawer the way its own X does, so a guard on the drawer's close covers every way out. */
  close?: (() => void) | undefined
  /** Where the content's footer goes (see `DrawerData.footer`); null until the drawer has drawn it. */
  footerSlot?: HTMLElement | null
  insideDrawer: true
  setDrawerData: (data: DrawerData) => void
}

type DrawerProviderProps = {
  children: React.ReactNode
  close: () => void
  footerSlot: HTMLElement | null
  setDrawerData: (data: DrawerData) => void
}

const DrawerContext = createContext<DrawerContextValue | null>(null)

export const DrawerProvider: React.FC<DrawerProviderProps> = ({ children, close, footerSlot, setDrawerData }) => {
  return (
    <DrawerContext.Provider
      value={{
        close,
        footerSlot,
        insideDrawer: true,
        setDrawerData,
      }}
    >
      {children}
    </DrawerContext.Provider>
  )
}

export const useDrawerContext = () => {
  const context = useContext(DrawerContext)

  return context ?? { close: undefined, footerSlot: null, insideDrawer: false, setDrawerData: noop }
}
