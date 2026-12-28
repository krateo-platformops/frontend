import { useEffect, useMemo, useState } from 'react'

import { typography } from '../../theme/tokens'

/**
 * A small row-action Button draws its label in Inter at the theme's bold weight. The width of that text is not a function of the number of
 * letters (a label of fourteen letters came out 79px, one of seven 49px), so the Table asks the browser: a canvas measures the label in the
 * button's own font. The column is then as wide as the buttons, no more and, above all, no less: a cut verb is worse than a roomy cell.
 */
export const buttonLabelFont = (fontSize: number): string => `${typography.weight.bold} ${fontSize}px ${typography.family}`

/**
 * The measuring function for `fontSize`, or undefined where nothing can measure (a test environment, a browser without OffscreenCanvas):
 * the estimate by letters stays there.
 */
export const labelMeasurer = (fontSize: number): ((label: string) => number) | undefined => {
  if (typeof OffscreenCanvas === 'undefined') { return undefined }
  const context = new OffscreenCanvas(1, 1).getContext('2d')
  if (!context) { return undefined }
  context.font = buttonLabelFont(fontSize)
  // A pixel of slack for the browser's own rounding: a label that is one pixel short is a cut one.
  return (label) => context.measureText(label).width + 1
}

/**
 * `labelMeasurer`, measured again when a web font finishes loading: before Inter is there the canvas measures the fallback face, and the
 * column would be sized to the wrong letters.
 */
export const useButtonLabelWidth = (fontSize: number): ((label: string) => number) | undefined => {
  const [fontsLoaded, setFontsLoaded] = useState(0)
  useEffect(() => {
    const fonts = typeof document === 'undefined' ? undefined : document.fonts
    if (!fonts?.addEventListener) { return undefined }
    const onLoaded = () => { setFontsLoaded((count) => count + 1) }
    fonts.addEventListener('loadingdone', onLoaded)
    return () => { fonts.removeEventListener('loadingdone', onLoaded) }
  }, [])
  // `fontsLoaded` is no input of the measurer: it is the reason to build it again.
  return useMemo(() => (fontsLoaded >= 0 ? labelMeasurer(fontSize) : undefined), [fontSize, fontsLoaded])
}
