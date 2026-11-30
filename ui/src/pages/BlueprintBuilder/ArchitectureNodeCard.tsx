/**
 * One resource on the architecture canvas — the 156×72 card of mockup screens 5 and 8.
 *
 * THREE LINES AND NOTHING ELSE, because 72px holds three: the kind and its API group (what it is),
 * the descriptor id (what the chart calls it), and the class pill (what supplies its readiness when
 * `readyWhen` is omitted — native, custom, composition). What the machine is DOING to the node in
 * the selected state is drawn by the card's border and opacity, not by more text.
 *
 * ITS STATES ARE G6's. The card is rendered in its own React root by G6 (no context reaches it —
 * only the props of this call), and it re-renders when the builder calls `setElementState` on the
 * live graph: stepping the machine redraws the cards where they stand, with no layout pass. So
 * `node.states` is the one input for how the card looks in a state, and the styles for each state
 * live in the stylesheet keyed on `data-states`.
 *
 * A REAL BUTTON. G6's `node:click` answers a pointer; a keyboard has no pointer, and G6 hit-tests a
 * forwarded click at its coordinates. So the card is a <button> that selects through the closure
 * the builder passes in, and Enter or Space on a focused card does exactly what a click does.
 *
 * THE WHOLE CARD IS THE DRAG HANDLE for drawing an edge (S4 decision D9): an interactive port cannot
 * live inside a <button>. The two port dots — dependencies come in on the left, dependents go out on
 * the right — are `aria-hidden` and only a cue. While an edge is drawn, a card it may land on says
 * so ("legal target · <readiness>", "drop here · accepts" under the pointer), and nothing else lights.
 */
import type { GraphNode } from '../../components/DependencyGraph'
import { type AppMessageKey, useTranslation } from '../../i18n'

import styles from './ArchitectureCanvas.module.css'
import type { ArchitectureNodeData } from './architectureGraph'
import { apiGroup } from './architectureView'
import { readinessShort } from './readyWhen'

/** [width, height] — the card's CSS box, and so what dagre reserves per node (C19). */
export const NODE_SIZE: [number, number] = [156, 72]

/** What each state means, said aloud: the card's accessible name carries it, not its colour. */
const STATE_WORDS: Record<string, AppMessageKey> = {
  absent: 'app.blueprint.card.state.absent',
  cycle: 'app.blueprint.card.state.cycle',
  drawSource: 'app.blueprint.card.state.draw-source',
  frontier: 'app.blueprint.card.state.frontier',
  legalTarget: 'app.blueprint.card.state.legal-target',
  lit: 'app.blueprint.card.state.lit',
  orthogonal: 'app.blueprint.card.state.orthogonal',
  pendingFrom: 'app.blueprint.card.state.pending-from',
  pendingTo: 'app.blueprint.card.state.pending-to',
  withheld: 'app.blueprint.card.state.withheld',
}

const CLASS_WORDS: Record<ArchitectureNodeData['resource']['class'], AppMessageKey> = {
  composition: 'app.blueprint.card.class.composition',
  custom: 'app.blueprint.card.class.custom',
  native: 'app.blueprint.card.class.native',
}

const CLASS_STYLE: Record<ArchitectureNodeData['resource']['class'], string | undefined> = {
  composition: styles.classComposition,
  custom: styles.classCustom,
  native: styles.classNative,
}

export const ArchitectureNodeCard = ({ node, onSelect }: {
  node: GraphNode<ArchitectureNodeData>
  onSelect: (id: string) => void
}) => {
  const { t } = useTranslation()
  const { resource } = node.data
  const states = node.states ?? []
  const said = states.map((state) => (STATE_WORDS[state] ? t(STATE_WORDS[state]) : undefined)).filter((word): word is string => !!word)
  const markers = [resource.lifecycle, resource.when ? t('app.blueprint.card.optional') : null].filter((marker): marker is string => !!marker)
  // The label REPLACES the visible text as the card's name, so every marker the card shows is said
  // in it too — the ×N (one card per forEach item) and the pills — or a screen reader never hears them.
  // A card an edge may land on says what it is ready by, in the pill and in its name alike.
  const legal = states.includes('legalTarget') ? t('app.blueprint.card.legal-target', { readiness: readinessShort(resource) }) : null
  const heard = [t('app.blueprint.card.heard', { class: t(CLASS_WORDS[resource.class]), id: node.id, kind: resource.kind }), ...(resource.forEach ? [t('app.blueprint.card.one-per-item')] : []), ...markers, ...said, ...(legal ? [legal] : [])]
  return (
    <button
      aria-label={heard.join(', ')}
      aria-pressed={states.includes('selected')}
      className={styles.card}
      data-optional={resource.when ? 'true' : undefined}
      data-states={states.join(' ')}
      data-testid={`node-card-${node.id}`}
      onClick={() => onSelect(node.id)}
      // The eyebrow truncates at 156px ("REPOSITORY · GITHU…"); the full kind and version on hover.
      title={`${resource.kind} · ${resource.apiVersion}`}
      type='button'
    >
      <span className={styles.cardEyebrow}>{`${resource.kind} · ${apiGroup(resource.apiVersion)}`}</span>
      <span className={styles.cardId}>
        {node.id}
        {/* One card stands for every item of a forEach — the ×N says so without a count it cannot know. */}
        {resource.forEach ? <span className={styles.cardEach}>{t('app.blueprint.card.each')}</span> : null}
      </span>
      <span className={styles.cardPills}>
        {legal ? (
          <span className={`${styles.classPill} ${styles.legalPill}`}>
            <span className={styles.legalIdle}>{legal}</span>
            <span className={styles.legalHover}>{t('app.blueprint.card.drop-here')}</span>
          </span>
        ) : (
          <>
            <span className={`${styles.classPill} ${CLASS_STYLE[resource.class] ?? ''}`}>{t(CLASS_WORDS[resource.class])}</span>
            {markers.map((marker) => <span className={styles.classPill} key={marker}>{marker}</span>)}
          </>
        )}
      </span>
      <span aria-hidden='true' className={`${styles.port} ${styles.portIn}`} />
      <span aria-hidden='true' className={`${styles.port} ${styles.portOut}`} />
    </button>
  )
}

export default ArchitectureNodeCard
