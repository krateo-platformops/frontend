import { Modal } from 'antd'
import { useEffect } from 'react'

import { buildConfirmModalProps } from '../src/hooks/confirmModalProps'
import type { RestActionConfirmation } from '../src/types/Widget'

import type { Fixtures } from './harness'

/**
 * `?fixture=confirmation-words&long=1`: the write confirmation with its three optional words: an alert whose items carry a tone, a note below
 * the alert, and a reason that keeps OK locked. `long=1` makes every sentence long, to see them wrap in a narrow window.
 */
const SHORT = {
  note: 'Others you can’t see are not listed. If there are any, they stay.',
  reason: 'It couldn’t be checked whether you can delete these things. OK stays off until that’s known.',
}
const LONG = {
  note: `${SHORT.note} ${SHORT.note} ${SHORT.note}`,
  reason: `${SHORT.reason} ${SHORT.reason}`,
}

const Fixture = ({ long }: { long: boolean }) => {
  const [modal, holder] = Modal.useModal()
  useEffect(() => {
    const words = long ? LONG : SHORT
    const confirmation: RestActionConfirmation = {
      alert: {
        items: [
          { label: 'billing · shop', tag: 'You can’t delete it', tone: 'error' },
          { label: 'catalog · shop', tag: 'You can delete it', tone: 'success' },
          { label: 'checkout · shop', tag: 'Can’t check', tone: 'warning' },
          { label: 'orders · shop', tag: 'Ready' },
        ],
        message: 'You can’t delete billing, so nothing is deleted.',
        type: 'error',
      },
      message: 'This removes the blueprint orders-db from the Platform.',
      note: words.note,
      okDisabledReason: words.reason,
      okLabel: 'Remove',
      title: 'Remove orders-db?',
    }
    const instance = modal.confirm(buildConfirmModalProps(undefined, () => undefined, () => undefined, confirmation))

    return () => { instance.destroy() }
  }, [long, modal])

  return <div>{holder}</div>
}

export const fixtures: Fixtures = {
  'confirmation-words': (params) => <Fixture long={params.get('long') === '1'} />,
}

export const followsLang = ['confirmation-words']
