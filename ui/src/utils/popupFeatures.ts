/**
 * The features of the small sign-in / step-up window: 520 wide and as tall as a provider's page can need (the first set-up of an authenticator
 * app can be about 1200 high, with the field for the code and its button at the bottom; a page taller than the window scrolls), but never taller
 * than the screen offers: the height is the screen's available height less a margin for the window's own bar and the desktop's, at most
 * `MAX_HEIGHT`, at least `MIN_HEIGHT`. No fixed number that is too big for a small laptop.
 */
export const POPUP_WIDTH = 520
export const POPUP_MAX_HEIGHT = 1200
export const POPUP_MIN_HEIGHT = 480
const MARGIN = 80

export const popupHeight = (availHeight: number | undefined): number => {
  if (availHeight === undefined || !Number.isFinite(availHeight) || availHeight <= 0) { return 680 }

  return Math.max(POPUP_MIN_HEIGHT, Math.min(POPUP_MAX_HEIGHT, Math.floor(availHeight - MARGIN)))
}

export const popupFeatures = (availHeight: number | undefined = typeof window === 'undefined' ? undefined : window.screen.availHeight): string =>
  `popup=yes,width=${POPUP_WIDTH},height=${popupHeight(availHeight)}`
