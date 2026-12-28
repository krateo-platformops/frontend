import { Modal } from 'antd'
import { useEffect } from 'react'

import { openAwaitWindow, type AwaitView } from '../src/hooks/awaitWindow'

import type { Fixtures } from './harness'

/**
 * `?fixture=await-window&state=waiting|stopped|refused`: the window of an `ops` entry that waits, opened the way the page opens it
 * (openAwaitWindow on a modal host, so it is the real window and not a copy). `state=stopped` and `refused` open it waiting and
 * then update it, as the set does. Every text can be given as `words=<json>` (the chart's own words in a real page); without it
 * the English ones below. awaitWindow.spec.ts measures what can and cannot leave it.
 */
const WORDS = {
  doneLabel: 'Deleted',
  keepOpen: 'Keep this page open. If you close or reload it, nothing goes on by itself.',
  message: 'The items are being deleted, then the parent is removed.',
  note: 'The parent is removed only when none is left.',
  otherLabel: 'New, not deleted',
  progress: '2 of 3 items deleted',
  refusedMessage: 'A new item appeared while you were waiting, so the parent was not removed. What was deleted doesn’t come back. Close and reopen this window to see the current list.',
  refusedTitle: 'Removal refused',
  stopLabel: 'Stop waiting',
  stoppedMessage: 'You stopped waiting. The parent is still there.',
  stoppedNote: 'checkout is still being deleted. What was deleted doesn’t come back.',
  stoppedTitle: 'Removal stopped',
  title: 'Removing orders-db',
  waitingLabel: 'Being deleted since 14:05',
}
type Words = typeof WORDS

const entriesFor = (words: Words, state: string): AwaitView['entries'] => (state === 'refused'
  ? [{ label: words.doneLabel, name: 'billing', namespace: 'shop', state: 'done' }, { label: words.doneLabel, name: 'catalog', namespace: 'shop', state: 'done' }, { label: words.otherLabel, name: 'orders', namespace: 'shop', state: 'other' }]
  : [{ label: words.doneLabel, name: 'billing', namespace: 'shop', state: 'done' }, { label: words.doneLabel, name: 'catalog', namespace: 'shop', state: 'done' }, { label: words.waitingLabel, name: 'checkout', namespace: 'shop', since: '2026-12-24T14:05:00Z', state: 'waiting' }])

const Fixture = ({ state, words }: { state: string; words: Words }) => {
  const [modal, holder] = Modal.useModal()
  useEffect(() => {
    const handlers = { onStop: () => undefined }
    const base: AwaitView = { entries: entriesFor(words, 'waiting'), keepOpen: words.keepOpen, message: words.message, note: words.note, phase: 'waiting', progress: words.progress, stopLabel: words.stopLabel, title: words.title, tone: 'info' }
    const stopped: AwaitView = { ...base, entries: entriesFor(words, 'stopped'), message: words.stoppedMessage, note: words.stoppedNote, phase: 'ended', title: words.stoppedTitle, tone: 'warning' }
    const open = openAwaitWindow(modal, base, { ...handlers, onStop: () => open.update(stopped) })
    if (state === 'refused') { open.update({ ...base, entries: entriesFor(words, 'refused'), message: words.refusedMessage, note: undefined, phase: 'ended', title: words.refusedTitle, tone: 'error' }) }
    if (state === 'stopped') { open.update(stopped) }

    return () => { open.close() }
  }, [modal, state, words])

  return <div>{holder}</div>
}

export const fixtures: Fixtures = {
  'await-window': (params) => {
    const given = params.get('words')

    return <Fixture state={params.get('state') ?? 'waiting'} words={{ ...WORDS, ...(given ? (JSON.parse(given) as Partial<Words>) : {}) }} />
  },
}

export const followsLang = ['await-window']
