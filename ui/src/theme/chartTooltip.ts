import { getColorCode } from './palette'

/**
 * A chart tooltip in the portal's own surface and ink. G2 draws its tooltip white with near-black text whatever the
 * theme, which on the dark page is a white box. G2 takes CSS per selector under `interaction.tooltip.css`; the colours
 * are read from the theme when the chart draws, and the charts are keyed on the theme mode, so a toggle redraws them.
 * Spread it into `interaction.tooltip`.
 */
export const chartTooltipCss = () => ({
  css: {
    '.g2-tooltip': { background: getColorCode('panelbg'), color: getColorCode('text') },
    '.g2-tooltip-list-item-name': { color: getColorCode('text') },
    '.g2-tooltip-list-item-value': { color: getColorCode('text') },
    '.g2-tooltip-title': { color: getColorCode('faint') },
  },
})
