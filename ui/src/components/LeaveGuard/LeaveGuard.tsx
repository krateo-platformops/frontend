import { Button, Modal } from 'antd'
import { useEffect, useRef } from 'react'
import { useBlocker, useLocation } from 'react-router'

import { type AppMessageKey, useTranslation } from '../../i18n'
import { LAYER } from '../../theme/layers'
import { closeLeaveRequest, dirtyEntries, openLeaveRequest, registerLeaveHost, useLeaveRequest } from '../../utils/leaveGuard'

/** The query parameters that say WHICH things a page is showing: the namespace menu (`ns`, `namespace`) and the project switcher (`projects`). */
const SCOPE_PARAMS = ['namespace', 'ns', 'projects']

const scopeOf = (search: string): string => {
  const params = new URLSearchParams(search)
  return JSON.stringify(SCOPE_PARAMS.map((key) => params.getAll(key)))
}

/**
 * The one dialog a form's unsaved changes are asked about (utils/leaveGuard.ts), mounted once in the
 * Shell. It also stops an in-app navigation (the Cancel button, a menu link, Back) while a page form
 * holds changes; a drawer's close asks through `askToLeave` and meets the same dialog. On the same path, a
 * change of the namespace or project scope is asked about too: the form is read again for the other one. Any
 * other parameter (a tab, a filter, a search, a page number) is not asked about.
 */
const LeaveGuard = () => {
  const { t } = useTranslation()
  const request = useLeaveRequest()
  // The question opens with the focus on the answer that loses nothing, whether a click or a key press asked it.
  const keep = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    (currentLocation.pathname !== nextLocation.pathname || scopeOf(currentLocation.search) !== scopeOf(nextLocation.search)) && dirtyEntries('page').length > 0)

  useEffect(() => {
    if (blocker.state !== 'blocked') { return }
    const held = dirtyEntries('page')
    // A draft is kept without the scope in its name: saved here, it would come back under the other one. So it is not offered.
    const staysOnPath = blocker.location.pathname === pathname
    openLeaveRequest({
      cancel: () => { blocker.reset() },
      entries: staysOnPath ? held.map((entry) => ({ ...entry, saveDraft: undefined })) : held,
      proceed: () => { blocker.proceed() },
    })
  }, [blocker, pathname])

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
      afterOpenChange={(open) => { if (open) { keep.current?.focus() } }}
      centered
      closable={false}
      footer={(
        <>
          <Button onClick={leave} type='text'>{t(resetting ? 'app.widgets.form.reset-ask.discard' : 'app.widgets.form.leave.discard')}</Button>
          <Button autoFocus onClick={keepEditing} ref={keep}>{t('app.widgets.form.leave.keep-editing')}</Button>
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
