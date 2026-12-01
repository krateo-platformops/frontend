import { createContext, useContext } from 'react'

// Marks the subtree rendered inside the Shell's Modal, so a write finished by a Form there closes the
// Modal (and only the Modal) — the way DrawerContext marks a Drawer. Outside a Modal: false.
const ModalContext = createContext<{ insideModal: true } | null>(null)

export const ModalProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <ModalContext.Provider value={{ insideModal: true }}>{children}</ModalContext.Provider>
)

export const useModalContext = () => useContext(ModalContext) ?? { insideModal: false }
