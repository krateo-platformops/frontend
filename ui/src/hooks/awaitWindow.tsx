/**
 * The window of an `ops` entry that waits — its props built as pure, testable data, like the confirm modal's.
 *
 * While the set waits the window cannot be left by the X, by Esc or by a click outside: the only way out is its stop button,
 * which has the focus (the person who walks away from the screen finds the set exactly where it was, and the one who means to leave says so).
 * When the wait ended, by a stop or by a write after it that was refused, it is an ordinary window again and can be closed.
 */
import { CloseCircleFilled, ExclamationCircleFilled, InfoCircleFilled } from '@ant-design/icons'
import { Alert, Button, Flex, Progress, theme, Typography } from 'antd'
import type { ModalFuncProps } from 'antd/es/modal/interface'
import type { ReactElement } from 'react'

import { t } from '../i18n'
import { LAYER } from '../theme/layers'

/** One line of the list the window shows: what it is, where it stands, in words that are already in the viewer's language. */
export interface AwaitViewEntry {
  label: string
  name: string
  /** Where it is: shown after the name, so two entries with the same name stay apart. */
  namespace?: string
  /** An ISO time, when the label says since when. */
  since?: string
  state: 'done' | 'other' | 'waiting'
}

export interface AwaitView {
  /** Set when the page cannot follow what is read: only the person's own click checks from then on. */
  cannotFollow?: { checkLabel: string; sentence: string }
  entries: AwaitViewEntry[]
  keepOpen?: string
  message?: string
  /** The label of the progress bar (it counts the entries that are done against all of them); the bar shows only with at least one entry. */
  progress?: string
  /** A line under the list: while waiting, what the wait is for; after a stop, what is still going on. */
  note?: string
  /** `waiting`: nothing leaves but the stop button. `ended`: a stop or a refusal; an ordinary window. */
  phase: 'ended' | 'waiting'
  stopLabel: string
  title: string
  tone: 'error' | 'info' | 'warning'
}

export interface AwaitHandlers {
  onCheckNow?: () => void
  onClose?: () => void
  onStop?: () => void
}

export interface AwaitWindow {
  close: () => void
  update: (view: AwaitView) => void
}

/** The icon beside the title, in the colour of the state: info while it waits, warning after a stop, error after a refusal. */
const ToneIcon = ({ tone }: { tone: AwaitView['tone'] }): ReactElement => {
  const { token } = theme.useToken()
  if (tone === 'error') { return <CloseCircleFilled data-tone='error' style={{ color: token.colorError }} /> }
  if (tone === 'warning') { return <ExclamationCircleFilled data-tone='warning' style={{ color: token.colorWarning }} /> }

  return <InfoCircleFilled data-tone='info' style={{ color: token.colorInfo }} />
}

/** The buttons, at the right, off the content by the theme's own spacing. */
const Footer = ({ children }: { children: ReactElement[] }): ReactElement => {
  const { token } = theme.useToken()

  return <Flex gap={token.marginXS} justify='flex-end' style={{ marginBlockStart: token.marginLG }}>{children}</Flex>
}

const Entries = ({ view }: { view: AwaitView }): ReactElement | null => {
  if (view.entries.length === 0) { return null }
  const { token } = theme.useToken()
  const done = view.entries.filter((entry) => entry.state === 'done').length
  const percent = Math.round(100 * done / view.entries.length)

  return (
    <Flex gap={4} vertical>
      {view.phase === 'waiting' ? <Progress aria-label={view.progress} percent={percent} showInfo={false} strokeColor={percent === 100 ? token.colorSuccess : token.colorPrimary} /> : null}
      {view.entries.map((entry) => (
        <Flex gap={8} justify='space-between' key={`${entry.namespace ?? ''}/${entry.name}`}>
          <span><Typography.Text strong>{entry.name}</Typography.Text>{entry.namespace ? <Typography.Text type='secondary'>{` · ${entry.namespace}`}</Typography.Text> : null}</span>
          <Typography.Text type={entry.state === 'done' ? 'success' : 'secondary'}>{entry.label}</Typography.Text>
        </Flex>
      ))}
    </Flex>
  )
}

/**
 * Waiting: the sentence, then a box that says the progress text over the bar and the list. After a stop or a refusal: the box says the
 * sentence (in the colour of what happened) over the list. Below: the note, why the page cannot follow if it cannot, and how long to keep the page.
 */
const Body = ({ view }: { view: AwaitView }): ReactElement => (
  <Flex gap={12} vertical>
    {view.phase === 'waiting' && view.message ? <Typography.Text>{view.message}</Typography.Text> : null}
    {view.phase === 'waiting' && view.entries.length > 0
      ? <Alert description={<Entries view={view} />} showIcon title={view.progress} type={view.tone} />
      : null}
    {view.phase === 'ended' && view.message ? <Alert description={<Entries view={view} />} showIcon title={view.message} type={view.tone} /> : null}
    {view.note ? <Typography.Text type='secondary'>{view.note}</Typography.Text> : null}
    {view.cannotFollow ? <Typography.Text type='secondary'>{view.cannotFollow.sentence}</Typography.Text> : null}
    {view.keepOpen && view.phase === 'waiting' ? <Typography.Text type='secondary'>{view.keepOpen}</Typography.Text> : null}
  </Flex>
)

export const buildAwaitModalProps = (view: AwaitView, handlers: AwaitHandlers): ModalFuncProps => {
  const waiting = view.phase === 'waiting'
  const buttons: ReactElement[] = []
  if (waiting && view.cannotFollow) {
    buttons.push(<Button key='check' onClick={() => handlers.onCheckNow?.()}>{view.cannotFollow.checkLabel}</Button>)
  }
  buttons.push(waiting
    ? <Button autoFocus key='stop' onClick={() => handlers.onStop?.()}>{view.stopLabel}</Button>
    : <Button autoFocus key='close' onClick={() => handlers.onClose?.()}>{t('app.common.actions.await.close')}</Button>)

  return {
    closable: !waiting,
    content: <Body view={view} />,
    footer: <Footer>{buttons}</Footer>,
    icon: <ToneIcon tone={view.tone} />,
    keyboard: !waiting,
    maskClosable: !waiting,
    onCancel: waiting ? undefined : handlers.onClose,
    title: view.title,
    width: 560,
    zIndex: LAYER.CONFIRM,
  }
}

/** Opens the window on the page's modal host. */
export const openAwaitWindow = (
  host: { confirm: (props: ModalFuncProps) => { destroy: () => void; update: (props: ModalFuncProps) => void } },
  view: AwaitView,
  handlers: AwaitHandlers,
): AwaitWindow => {
  const held: { instance?: { destroy: () => void; update: (props: ModalFuncProps) => void } } = {}
  const wired: AwaitHandlers = {
    ...handlers,
    onClose: () => {
      held.instance?.destroy()
      handlers.onClose?.()
    },
  }
  held.instance = host.confirm(buildAwaitModalProps(view, wired))

  return {
    close: () => { held.instance?.destroy() },
    update: (next) => { held.instance?.update(buildAwaitModalProps(next, wired)) },
  }
}
