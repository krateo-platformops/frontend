import { useTranslation } from '../../i18n'

import styles from './FlowChart.module.css'

/**
 * The legend a graph with inferred edges carries: the dashed line, and what it means. Drawn only when an edge is
 * inferred (`parentRefs[].inferred`), so a graph without one has exactly the DOM it always had.
 */
const FlowLegend = () => {
  const { t } = useTranslation()
  return (
    <ul aria-label={t('app.common.chart-legend.aria')} className={styles.legend}>
      <li className={styles.legendItem}>
        <svg aria-hidden='true' className={styles.legendLine} focusable='false' height='2' viewBox='0 0 28 2' width='28'>
          <line stroke='currentColor' strokeDasharray='5 4' strokeWidth='2' x1='0' x2='28' y1='1' y2='1' />
        </svg>
        {t('app.widgets.flow.inferred-reference')}
      </li>
    </ul>
  )
}

export default FlowLegend
