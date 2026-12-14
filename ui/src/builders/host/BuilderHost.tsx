/**
 * THE BUILDER HOST (T4, frontend#410) — one authoring surface for every Builder, configured by its
 * spec and filled by the plugins it names.
 *
 * WHAT IT OWNS, which the Page and Blueprint builders each used to wire by hand:
 *
 * - WHOSE DRAFT IS HELD. The draft broadcast, and a replay asked for on mount so a draft held before
 *   this page opened is shown. A draft of the Builder's kind is drawn; any other is parked behind the
 *   empty state and never read (heldMode.ts).
 * - THE PREVIEW SURFACE CLAIM for the Builder's draft kind while mounted, so the Agentiko drawer
 *   does not open over the same draft — its close would tear down what this page still shows.
 * - THE HEADER. Title and copy from `spec.label` and the draft kind's words; the draft record's save
 *   indicator; Preview · Undo · Publish · Close draft. Preview renders (`preview.mode: render`) or
 *   scrolls to the live result (`sandbox-apply`). Publish asks the provider with the one person-publish
 *   verb the Builder allows — the provider still runs the destination form and the blast-radius
 *   confirm a person answers — and shows its answer. Close draft is confirmed, in useCloseDraftCopy's
 *   words (kept when the draft has a record, discarded when it has none).
 * - RESUME. `?resume=` (and `?adopt=`, for a kind that has a legacy form), held by the provider.
 * - THE FILES PANE: PreviewContent's tabs, the file a slot asked to reveal, and the edit verdicts.
 * - THE FRAME the canvas plugin names (frames.ts), with the palette, canvas and inspector plugins the
 *   Builder names in their slots, each drawing the workbench of the Builder's draft kind.
 *
 * WHAT IT NEVER DOES. It never publishes: Publish only asks. It never reads another kind's files. And a
 * Builder it cannot mount — a plugin, a check or a workbench this build does not ship, or a plugin
 * paired with another kind's workbench — is said in sentences where the builder would have been.
 */
import { Alert, Button, Popconfirm, Space, Tooltip } from 'antd'
import { Link } from 'react-router'
import {
  useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore,
  type CSSProperties, type ReactNode,
} from 'react'

import type { DraftKind } from '../../components/Agentiko/blueprintDraftStore'
import { draftHistory } from '../../components/Agentiko/draftHistory'
import { DraftProblemsAlert } from '../../components/Agentiko/DraftProblemsAlert'
import DraftSaveIndicator, { useCloseDraftCopy } from '../../components/Agentiko/DraftSaveIndicator'
import type { AgentikoPreviewPayload } from '../../components/Agentiko/previewBus'
import { claimPreviewSurface, onDraftChanged, requestDraftReplay, type DraftChangedDetail } from '../../components/Agentiko/previewDraftChanged'
import { emitDraftClose, onDraftClose } from '../../components/Agentiko/previewDraftClose'
import { emitDraftUndo } from '../../components/Agentiko/previewDraftUndo'
import { emitPublishRequest, onPublishConfirmed, onPublishResult, type PublishRequestDetail } from '../../components/Agentiko/previewPublishRequest'
import { PreviewContent, type RestDefVerdicts } from '../../components/Agentiko/previewSurface'
import { useDraftResume } from '../../components/Agentiko/useDraftResume'
import DismissButton, { dismissButtonProps } from '../../components/DismissButton'
import ScreenHeader from '../../components/ScreenHeader'
import StatusPill from '../../components/StatusPill'
import { ConfigContext } from '../../context/ConfigContext'
import { RoutesContext } from '../../context/RoutesContext'
import { t } from '../../i18n'
import { startPagePublish, type InteractionSpan } from '../../otel/interactions'
import { SplitDivider } from '../../pages/PageBuilder/SplitDivider'
import { registryUnavailable } from '../builderRegistry'
import type { Builder } from '../builderSpec'
import { findDraftKindPlugin, type DraftKindPlugin } from '../draftKinds'
import { draftNoun } from '../draftNoun'
import { builderRefusals, resolvePlugin } from '../pluginRegistry'

import BuilderGuide from './BuilderGuide'
import { nextStepAfterMerge } from './nextStep'
import { FRAME_STYLES } from './frames'
import { heldModeOf } from './heldMode'
import type { CanvasPlugin, HostDraft, SlotPlugin, Workbench, WorkbenchPlugin } from './hostTypes'
import { resolveWorkbench } from './workbenches'

const NOTHING: Record<string, string> = {}
const NOTHING_HELD: DraftChangedDetail = { files: NOTHING, kind: null, problems: [] }

/**
 * The verbs a PERSON's Publish may send (previewPublishRequest). A Builder's publish verb is the one
 * of these its `verbs.allowed` names; the provider then asks the Builder that allows it.
 */
const PERSON_PUBLISH_VERBS: readonly PublishRequestDetail['verb'][] = ['publishPage', 'publishBlueprint', 'publishRestDef']

/** Everything the host resolved from a Builder before mounting it. */
interface Parts {
  kind: DraftKind
  workbench: WorkbenchPlugin
  nounKeys: DraftKindPlugin['nounKeys']
  palette: SlotPlugin
  canvas: CanvasPlugin
  inspector: SlotPlugin
}

/** The Builder's parts, or every reason one of them cannot be mounted. */
const resolveParts = (builder: Builder): { ok: true; parts: Parts } | { ok: false; problems: string[] } => {
  const { spec } = builder
  const problems = builderRefusals(spec)
  const workbench = resolveWorkbench(spec.draftKind)
  if (!workbench.ok) { problems.push(workbench.refusal) }
  const draftKind = findDraftKindPlugin(spec.draftKind)
  if (!draftKind) { problems.push(t('app.builder.host.no-words', { kind: spec.draftKind })) }
  const palette = resolvePlugin('palette', spec.palette.plugin)
  const canvas = resolvePlugin('canvas', spec.canvas.plugin)
  const inspector = resolvePlugin('inspector', spec.inspector.plugin)
  // A plugin draws one draft kind's workbench: paired with another, it would read state it was never given.
  for (const resolved of [palette, canvas, inspector]) {
    if (resolved.ok && resolved.implementation.kind !== spec.draftKind) {
      problems.push(t('app.builder.host.plugin-pairing', { draftKind: spec.draftKind, name: resolved.name, pluginKind: resolved.implementation.kind, slot: resolved.slot }))
    }
  }
  if (problems.length || !workbench.ok || !draftKind || !palette.ok || !canvas.ok || !inspector.ok) {
    return { ok: false, problems }
  }
  return {
    ok: true,
    parts: { canvas: canvas.implementation, inspector: inspector.implementation, kind: workbench.kind, nounKeys: draftKind.nounKeys, palette: palette.implementation, workbench: workbench.plugin },
  }
}

/** A Builder this frontend cannot mount: said where its page would have been. */
const Refused = ({ label, problems }: { label: string; problems: string[] }) => {
  const styles = FRAME_STYLES.panes
  return (
    <div className={styles.page}>
      <ScreenHeader title={label}>
        <Alert
          description={<ul>{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>}
          showIcon
          title={t('app.builder.host.refused-title', { label })}
          type='error'
        />
      </ScreenHeader>
    </div>
  )
}

const Mounted = ({ builder, parts }: { builder: Builder; parts: Parts }) => {
  const { spec } = builder
  const { kind, nounKeys } = parts
  const { frame } = parts.canvas
  const styles = FRAME_STYLES[frame]
  // `useContext`, not a throwing hook: a builder mounts bare in tests and degrades without config.
  const api = useContext(ConfigContext)?.config?.api
  const [held, setHeld] = useState<DraftChangedDetail>(NOTHING_HELD)
  // The file a slot asked the files pane to reveal — and a count of the requests, because asking for
  // the SAME file again (after Source, or after scrolling away) must reveal it again.
  const [focus, setFocus] = useState<{ path: string; nonce: number } | null>(null)
  const openFile = useCallback((path: string | null) => setFocus((last) => (path === null ? null : { nonce: (last?.nonce ?? 0) + 1, path })), [])
  // Re-validated verdicts after an applied edit, so the Alert blocks reflect the latest draft.
  const [editVerdicts, setEditVerdicts] = useState<RestDefVerdicts | null>(null)
  const resetVerdicts = useCallback(() => setEditVerdicts(null), [])
  // The publish in flight, and its answer — shown here: the person who pressed Publish is looking at
  // this page, not at the conversation.
  const [publishing, setPublishing] = useState(false)
  const [published, setPublished] = useState<{ denial: string | null; deepLink: string | null } | null>(null)
  const publishId = useRef<string | null>(null)
  // The pages this person can open, for the one step after the merge (nextStepAfterMerge).
  const menuRoutes = useContext(RoutesContext)?.menuRoutes
  // How many steps back are available — read from the history so the control cannot claim one.
  const undoDepth = useSyncExternalStore(draftHistory.subscribe, draftHistory.depth, draftHistory.depth)
  const blockerId = useId()
  const closeCopy = useCloseDraftCopy(kind)
  const sideRef = useRef<HTMLDivElement>(null)
  // The result, so Preview can take a person to a live render without anyone hunting for it.
  const resultRef = useRef<HTMLElement | null>(null)
  // The `split` frame's canvas share of the centre column. Opens favouring the canvas — you place
  // before you verify — but the result is VISIBLE from the first frame, which is the point.
  const [split, setSplit] = useState(60)
  const workbenchRef = useRef<Workbench | null>(null)

  useEffect(() => claimPreviewSurface(kind), [kind])

  useEffect(() => onDraftChanged(setHeld), [])

  // X5 `krateo.page.publish`: started when the provider says OUR publish's write was confirmed (the
  // blast-radius Confirm — the last of the two gates after the press), ended when THIS surface
  // renders the provider's answer. See `startPagePublish` for why those are the boundaries.
  const publishSpan = useRef<InteractionSpan | null>(null)

  // The confirm was answered: from here every millisecond is the platform's. A publish cancelled at
  // either gate, or refused before them, is never confirmed and starts nothing. `spec.route` is the
  // path the shell MOUNTS this Builder at (builderRoutes.tsx) — a route pattern with no parameters,
  // so it is already the templated route and one metric series per Builder. Taking it from the spec
  // rather than from the location also keeps this surface, which mounts bare in tests, off the
  // router's hooks.
  useEffect(() => onPublishConfirmed(({ id }) => {
    if (publishId.current !== id) {
      return
    }
    publishSpan.current?.abandoned()
    publishSpan.current = startPagePublish(spec.route)
  }), [spec.route])

  // The answer to OUR publish, ignoring any other surface's.
  useEffect(() => onPublishResult(({ deepLink, denial, id }) => {
    if (publishId.current !== id) {
      return
    }
    publishId.current = null
    setPublishing(false)
    setPublished({ deepLink, denial })
    // A refusal is the outcome, and it is a failure: the person confirmed the write and nothing was
    // published. ERROR status with no status code — the publish is not an HTTP call this surface
    // makes, and the SLI reads "ERROR, no code" as the failure. A denial that came BEFORE the
    // confirm (a cancelled gate, a refusal said first) finds no span here: none was started.
    if (denial === null) {
      publishSpan.current?.ok()
    } else {
      publishSpan.current?.failed('the provider refused the publish')
    }
    publishSpan.current = null
  }), [])

  // Leaving the builder with a publish still unanswered is an abandonment: marked, never dropped,
  // or the abandonment rate hides. Never `false` — the flag is boolean `true` or absent.
  useEffect(() => () => {
    publishSpan.current?.abandoned()
    publishSpan.current = null
  }, [])

  // A discard — this page's or anyone's: nothing shown describes a held draft any more. What is held
  // is the provider's to broadcast; until it does, this view holds nothing.
  useEffect(() => onDraftClose(() => {
    setHeld(NOTHING_HELD)
    setFocus(null)
    setEditVerdicts(null)
    setPublished(null)
  }), [])

  // A `?resume=` that replaced the draft: the same forgetting, and the workbench's own.
  const onResumed = useCallback(() => {
    setFocus(null)
    setEditVerdicts(null)
    setPublished(null)
    workbenchRef.current?.onResumed()
  }, [])
  const resumed = useDraftResume({
    ...(parts.workbench.allowAdopt ? { allowAdopt: true } : {}),
    kind,
    onResumed,
    sandboxNamespace: api?.PREVIEW_SANDBOX_NAMESPACE,
    snowplowBaseUrl: api?.SNOWPLOW_API_BASE_URL,
  })

  const mode = heldModeOf(held, kind)
  const files = mode === 'own' ? held.files : NOTHING
  const host: HostDraft = { api, builder, files, held, kind, mode, openFile, resetVerdicts, sideRef, spec }
  const workbench = parts.workbench.useWorkbench(host)
  workbenchRef.current = workbench

  // The replay is asked for AFTER every listener is on — the host's above, and the workbench's, which
  // its hook declared just now. The provider answers a replay synchronously, so a listener registered
  // in a later effect would miss the draft that was held before this page mounted (a workbench that
  // plans from the last broadcast would then plan against nothing). Effects run in declaration order.
  useEffect(() => { requestDraftReplay() }, [])

  // The ONE person-publish verb the Builder allows. None, or more than one, and Publish stays off with
  // the reason — which of two publish verbs a Builder meant is never guessed.
  const publishVerbs = useMemo(() => PERSON_PUBLISH_VERBS.filter((verb) => spec.verbs.allowed.includes(verb)), [spec])
  const publishVerb = publishVerbs.length === 1 ? publishVerbs[0] : null
  let verbRefusal: string | null = null
  if (!publishVerbs.length) {
    verbRefusal = t('app.builder.host.no-publish-verb', { label: spec.label })
  } else if (publishVerbs.length > 1) {
    verbRefusal = t('app.builder.host.many-publish-verbs', { count: publishVerbs.length, first: publishVerbs[0], label: spec.label, second: publishVerbs[1], third: publishVerbs[2] ?? '' })
  }
  const publish = () => {
    if (!publishVerb) { return }
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    publishId.current = id
    setPublished(null)
    setPublishing(true)
    // The span does NOT start here: the press is followed by two human gates (the destination form
    // and the blast-radius confirm), and it starts at the second one's Confirm (onPublishConfirmed).
    // A press while one is still unanswered (the button is `loading`, so antd swallows the click —
    // but `publishId` would move on regardless) leaves the earlier press's answer unrenderable
    // here. That span, if its write was confirmed, ends abandoned rather than being dropped unended.
    publishSpan.current?.abandoned()
    publishSpan.current = null
    emitPublishRequest({ id, verb: publishVerb })
  }

  const title = t('app.builder.host.title', { noun: draftNoun({ nounKeys }, 'builder') })
  const { summary } = parts.workbench
  // What the files pane shows — null when nothing of this Builder's is, and the empty state is.
  const shown = mode === 'parked' ? null : workbench.shown
  const rendering = workbench.preview?.pending ?? false

  // A render preview asks the provider; a live one is already on the page, so Preview takes you there.
  const renders = spec.preview.mode === 'render' && workbench.preview
  const previewButton = renders
    ? <Button loading={rendering} onClick={workbench.preview?.run}>{rendering ? t('app.builder.host.previewing') : t('app.builder.host.preview')}</Button>
    : <Button onClick={() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>{t('app.builder.host.preview')}</Button>
  const undoButton = <Button disabled={!undoDepth} onClick={() => emitDraftUndo()}>{t('app.builder.host.undo')}</Button>
  // How it gets built, under the head in every frame and state.
  const guide = <BuilderGuide builderName={builder.metadata.name} guide={spec.guide} />

  // Confirmed rather than immediate. The provider drops the held draft, not only this view; whether
  // the draft stays stored (close) or goes (discard) is useCloseDraftCopy's to say.
  const closeButton = (
    <Popconfirm cancelButtonProps={dismissButtonProps} cancelText={t('app.builder.host.keep-editing')} okButtonProps={{ danger: closeCopy.okText === 'Discard' }} okText={closeCopy.okText} onConfirm={emitDraftClose} title={closeCopy.title}>
      <DismissButton>{t('app.builder.host.close-draft')}</DismissButton>
    </Popconfirm>
  )
  // Only a publish that landed has a step after it.
  const nextStep = published && !published.denial ? nextStepAfterMerge(spec.draftKind, menuRoutes ?? []) : null
  const publishedAlert = published ? (
    <Alert
      action={published.deepLink
        ? <Button href={published.deepLink} rel='noreferrer' target='_blank' type='link'>{t('app.builder.host.open-change-request')}</Button>
        : null}
      closable
      onClose={() => setPublished(null)}
      showIcon
      description={nextStep ? (
        <span data-testid='builder-next-step'>
          {t(nextStep.message)}
          {' '}
          <Link to={nextStep.route}>{t(nextStep.action)}</Link>
        </span>
      ) : undefined}
      title={published.denial ?? t('app.builder.host.published')}
      type={published.denial ? 'warning' : 'success'}
    />
  ) : null

  const { Component: Palette } = parts.palette
  const { Component: Canvas } = parts.canvas
  const { Component: Inspector } = parts.inspector
  const wrap = workbench.wrapBody ?? ((node: ReactNode) => node)
  const filesPane = (payload: AgentikoPreviewPayload, hideDraftProblems: boolean) => (
    <PreviewContent
      caption={workbench.files.caption}
      editVerdicts={editVerdicts}
      focusNonce={focus?.nonce}
      focusPath={focus?.path ?? null}
      hideDraftProblems={hideDraftProblems || undefined}
      highlight={workbench.files.highlight}
      liveFiles={files}
      onVerdicts={setEditVerdicts}
      payload={payload}
      sourceNotes={workbench.files.sourceNotes}
    />
  )

  if (frame === 'split') {
    return (
      <div className={styles.page}>
        {workbench.before}
        {/* Status (the draft record's autosave: Saving…, Saved · HH:MM, or Not saved — and why) and
            actions sit together on the trailing edge, one row, centred on title + subtitle (P26); no crumb above (P27). */}
        <ScreenHeader
          actions={shown ? (
            <Space wrap>
              {previewButton}
              {undoButton}
              {verbRefusal ? (
                // Off, and why — the same anchor and read-aloud reason as the panes frame's gate.
                <Tooltip title={verbRefusal}>
                  <span className={styles.tooltipAnchor}>
                    <Button aria-describedby={blockerId} disabled type='primary'>{t('app.builder.host.publish')}</Button>
                  </span>
                </Tooltip>
              ) : (
                <Button loading={publishing} onClick={publish} type='primary'>
                  {publishing ? t('app.builder.host.publishing') : t('app.builder.host.publish')}
                </Button>
              )}
              {closeButton}
            </Space>
          ) : null}
          status={shown ? <DraftSaveIndicator kind={kind} /> : null}
          subtitle={summary}
          title={title}
        >
          {shown && verbRefusal ? <span className={styles.srOnly} id={blockerId}>{verbRefusal}</span> : null}
          {resumed}
          {workbench.notices}
          {publishedAlert}
        </ScreenHeader>
        {guide}
        {shown ? (
          <>
            {wrap(
              /* BUILD ABOVE, RESULT BELOW — and exactly one tab bar on the page: the files pane's. */
              <div className={styles.build}>
                <section className={styles.palette}><Palette workbench={workbench} /></section>
                {/* PLACE ABOVE, VERIFY BELOW — see SplitDivider for what a result off-screen cost. */}
                <div className={styles.centre} style={{ '--split': `${split}%` } as CSSProperties}>
                  <section className={styles.canvas}><Canvas workbench={workbench} /></section>
                  <SplitDivider onChange={setSplit} value={split} />
                  <div className={styles.result} ref={(element) => { resultRef.current = element }}>
                    {filesPane(shown, false)}
                  </div>
                </div>
                <div className={styles.structure}><Inspector workbench={workbench} /></div>
              </div>,
            )}
            {workbench.after}
          </>
        ) : workbench.empty}
      </div>
    )
  }

  if (!shown) {
    return (
      <div className={styles.page}>
        {workbench.before}
        <ScreenHeader subtitle={summary} title={title} />
        {resumed}
        {guide}
        {workbench.empty}
      </div>
    )
  }

  // Why Publish is off, in the order a person would fix it — or null when it is on.
  const problems = held.problems?.length ?? 0
  let blocker: string | null = null
  if (verbRefusal) {
    blocker = verbRefusal
  } else if (rendering) {
    blocker = t('app.builder.host.blocker-preview-running')
  } else if (problems) {
    blocker = t('app.builder.host.blocker-problems', { count: problems, noun: draftNoun({ nounKeys }, 'a') })
  } else if (held.previewed !== true) {
    blocker = t('app.builder.host.blocker-preview-needed', { noun: draftNoun({ nounKeys }, 'the') })
  }
  const { meta, name } = workbench.title

  return (
    <div className={styles.page}>
      {workbench.before}
      <ScreenHeader
        actions={(
          <Space wrap>
            {previewButton}
            {undoButton}
            {/* The Tooltip holds a SPAN, not the button: it writes its own aria-describedby onto
                its child (the popup's id, and only while open), which would replace the button's
                reference to the always-present reason below. */}
            <Tooltip title={blocker}>
              <span className={styles.tooltipAnchor}>
                <Button
                  aria-describedby={blocker ? blockerId : undefined}
                  disabled={!!blocker}
                  loading={publishing}
                  onClick={publish}
                  type='primary'
                >
                  {publishing ? t('app.builder.host.publishing') : t('app.builder.host.publish')}
                </Button>
              </span>
            </Tooltip>
            {closeButton}
          </Space>
        )}
        meta={meta}
        status={(
          <>
            {/* The draft record's autosave: Saving…, Saved · HH:MM, or Not saved — and why. */}
            <DraftSaveIndicator kind={kind} />
            {/* A count, with no cap to measure it against (frontend#367). */}
            <span className={styles.countPill} title={t('app.builder.host.files-title')}>{t('app.builder.host.file-count', { count: Object.keys(files).length })}</span>
            {/* The EXCEPTION only (status indicators are exception-only): nothing marks a draft whose
                preview stands. `previewed` absent means unknown — no claim either way. */}
            {held.previewed === false ? <StatusPill color='warning' label={t('app.builder.host.preview-needed')} /> : null}
          </>
        )}
        title={name}
      >
        {blocker ? <span className={styles.srOnly} id={blockerId}>{blocker}</span> : null}
        {resumed}
        <DraftProblemsAlert diagnostics={held.problemDiagnostics} problems={held.problems ?? []} />
        {workbench.notices}
        {publishedAlert}
      </ScreenHeader>
      {guide}

      {wrap(
        <div className={styles.body}>
          <Palette workbench={workbench} />
          <div className={styles.centre}>
            <Canvas workbench={workbench} />
            {/* The draft's files | Source. Editable in place; each accepted edit rides the file-edit
                bus into the held draft, and turns Publish off until the next Preview. */}
            <section
              aria-label={draftNoun({ nounKeys }, 'files-pane')}
              className={`${styles.pane} ${styles.filesPane}`}
              ref={(element) => { resultRef.current = element }}
            >
              <div className={styles.section}>
                {filesPane(shown, true)}
              </div>
            </section>
          </div>
          <div className={styles.side} ref={sideRef}>
            <Inspector workbench={workbench} />
          </div>
        </div>,
      )}
      {workbench.after}
    </div>
  )
}

/**
 * The page for one Builder. `undefined` — no Builder answers where one was asked for — is said,
 * like any Builder that cannot be mounted.
 */
export const BuilderHost = ({ builder, name }: { builder: Builder | undefined; name?: string }) => {
  const resolved = useMemo(() => (builder ? resolveParts(builder) : null), [builder])
  if (!builder || !resolved) {
    const unavailable = registryUnavailable()
    return (
      <Refused
        label={name ?? t('app.builder.host.refused-fallback-label')}
        problems={[unavailable
          ? t('app.builder.host.unavailable-named', { name: name ?? '', reason: unavailable })
          : t('app.builder.host.not-loaded', { name: name ?? '' })]}
      />
    )
  }
  if (!resolved.ok) {
    return <Refused label={builder.spec.label} problems={resolved.problems} />
  }
  // Keyed by the Builder: another Builder is another workbench, whose hooks are its own.
  return <Mounted builder={builder} key={builder.metadata.name} parts={resolved.parts} />
}

export default BuilderHost
