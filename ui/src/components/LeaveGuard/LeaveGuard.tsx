import { Button, Modal } from 'antd'
import { useEffect } from 'react'
import { useBlocker } from 'react-router'

import { type AppMessageKey, useTranslation } from '../../i18n'
import { LAYER } from '../../theme/layers'
import { closeLeaveRequest, dirtyEntries, openLeaveRequest, registerLeaveHost, useLeaveRequest } from '../../utils/leaveGuard'

/**
 * The one dialog a form's unsaved changes are asked about (utils/leaveGuard.ts), mounted once in the
 * Shell. It also stops an in-app navigation (the Cancel button, a menu link, Back) while a page form
 * holds changes; a drawer's close asks through `askToLeave` and meets the same dialog. Navigation
 * that keeps the path (a filter in the query string) leaves the form where it is, so it is not asked.
 */
const LeaveGuard = () => {
  const { t } = useTranslation()
  const request = useLeaveRequest()
  const blocker = useBlocker(({ currentLocation, nextLocation }) => currentLocation.pathname !== nextLocation.pathname && dirtyEntries('page').length > 0)

  useEffect(() => {
    if (blocker.state !== 'blocked') { return }
    openLeaveRequest({
      cancel: () => { blocker.reset() },
      entries: dirtyEntries('page'),
      proceed: () => { blocker.proceed() },
    })
  }, [blocker])

  // The question belongs to the host that draws it: unmounted, it is not asked.
  useEffect(() => closeLeaveRequest, [])
  useEffect(() => registerLeaveHost(), [])

  if (!request) { return null }

  const { entries } = request
  const changed = entries.reduce((sum, entry) => sum + entry.changed(), 0)
  const [only] = entries
  const name = entries.length === 1 ? only?.name() : undefined
  const verb = only?.verb() === 'update' ? 'update' : 'create'
  const resetting = request.reset === true
  const offersDraft = !resetting && entries.every((entry) => entry.saveDraft !== undefined)

  let title = t('app.widgets.form.leave.title')
  if (name) { title = t(verb === 'update' ? 'app.widgets.form.leave.title-update' : 'app.widgets.form.leave.title-create', { name }) }
  if (resetting) { title = t('app.widgets.form.reset-ask.title') }
  let body: AppMessageKey = offersDraft ? 'app.widgets.form.leave.body-draft' : 'app.widgets.form.leave.body'
  if (resetting) { body = 'app.widgets.form.reset-ask.body' }

  const keepEditing = () => {
    closeLeaveRequest()
    request.cancel()
  }
  const leave = () => {
    closeLeaveRequest()
    request.proceed()
  }
  // A draft that could not be kept (the browser's storage is full) keeps the person here: the Form has said so.
  const saveAndLeave = () => {
    if (entries.every((entry) => entry.saveDraft?.() === true)) { leave() }
  }

  return (
    <Modal
      centered
      closable={false}
      footer={(
        <>
          <Button onClick={leave} type='text'>{t(resetting ? 'app.widgets.form.reset-ask.discard' : 'app.widgets.form.leave.discard')}</Button>
          <Button onClick={keepEditing}>{t('app.widgets.form.leave.keep-editing')}</Button>
          {offersDraft ? <Button onClick={saveAndLeave} type='primary'>{t('app.widgets.form.leave.save-draft')}</Button> : null}
        </>
      )}
      mask={{ closable: false }}
      onCancel={keepEditing}
      open
      title={title}
      width={420}
      zIndex={LAYER.LEAVE}
    >
      {t(body, { count: changed })}
    </Modal>
  )
}

export default LeaveGuard
