import { useIconsWhenIdle } from './useIconsWhenIdle'

/** `useIconsWhenIdle` for a page that has no hook of its own to put it in (the public page): mounted inside its query client. */
export const IconsWhenIdle = () => {
  useIconsWhenIdle()

  return null
}
