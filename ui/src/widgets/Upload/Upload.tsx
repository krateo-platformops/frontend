import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { useQueryClient } from '@tanstack/react-query'
import { Button, Upload as AntdUpload, type UploadProps } from 'antd'
import useApp from 'antd/es/app/useApp'

import { useConfigContext } from '../../context/ConfigContext'
import { t } from '../../i18n'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import { signInToAct, useWidgetTransport } from '../../transport/widgetTransport'
import type { WidgetProps } from '../../types/Widget'
import { getResourceRef } from '../../utils/utils'

import type { Upload as WidgetType } from './Upload.type'

export type UploadWidgetData = WidgetType['spec']['widgetData']

const Upload = ({ resourcesRefs, uid, widgetData }: WidgetProps<UploadWidgetData>) => {
  const { accept, directory, errorMessage, label, listType, maxCount, multiple, resourceRefId, successMessage } = widgetData
  // antd Upload `name`, with back-compat for the legacy `fieldName`.
  const name = widgetData.name ?? (widgetData as { fieldName?: string }).fieldName

  const { config } = useConfigContext()
  const { notification } = useApp()
  const queryClient = useQueryClient()
  // An upload is a write, so it needs the signed-in session; a public page has none (the anonymous
  // transport), and the upload is refused before any request is opened.
  const { session, writes } = useWidgetTransport()

  const resourceRef = getResourceRef(resourceRefId, resourcesRefs)

  const customRequest: UploadProps['customRequest'] = ({ file, onError, onProgress, onSuccess }) => {
    if (!writes || !session) {
      const error = new Error(signInToAct())
      notification.info({ description: signInToAct(), message: t('app.common.actions.sign-in.title') })
      onError?.(error)
      return
    }

    if (!resourceRef?.path) {
      const error = new Error(`Upload target not found (resourceRefId: ${resourceRefId})`)
      notification.error({ description: error.message, message: t('app.widgets.upload.failed') })
      onError?.(error)
      return
    }

    const url = `${config!.api.SNOWPLOW_API_BASE_URL}${resourceRef.path}`
    const formData = new FormData()
    formData.append(name || 'file', file as Blob)

    const xhr = new XMLHttpRequest()
    xhr.open(resourceRef.verb || 'POST', url)
    xhr.setRequestHeader('Authorization', `Bearer ${session.getAccessToken()}`)

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress?.({ percent: (event.loaded / event.total) * 100 })
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onSuccess?.(xhr.response)
        notification.success({ message: successMessage || t('app.widgets.upload.complete') })
        // Refresh widget data only (key ['widgets', ...]); don't blow away the SSE events cache.
        void queryClient.invalidateQueries({ queryKey: ['widgets'] })
      } else {
        const error = new Error(`Upload failed: ${xhr.status} ${xhr.statusText}`)
        onError?.(error)
        notification.error({ description: error.message, message: errorMessage || t('app.widgets.upload.failed') })
      }
    }

    xhr.onerror = () => {
      const error = new Error('Upload failed: network error')
      onError?.(error)
      notification.error({ description: error.message, message: errorMessage || t('app.widgets.upload.failed') })
    }

    xhr.send(formData)
  }

  // antd's `maxCount` only shortens the list it shows: it still sends every file chosen. The files it would not list (the earliest of a
  // choice of more than `maxCount`) are left out here, so what is sent is what the list shows.
  const beforeUpload: UploadProps['beforeUpload'] = (file, chosen) =>
    (maxCount !== undefined && chosen.indexOf(file) < chosen.length - maxCount ? AntdUpload.LIST_IGNORE : true)

  const isCard = listType === 'picture-card' || listType === 'picture-circle'

  return (
    <AntdUpload
      accept={accept}
      beforeUpload={beforeUpload}
      customRequest={customRequest}
      directory={directory}
      key={uid}
      listType={listType}
      maxCount={maxCount}
      multiple={multiple}
    >
      {isCard ? (label || t('app.widgets.upload.label')) : <Button icon={<FontAwesomeIcon icon={['fas', 'upload'] as IconProp} />}>{label || t('app.widgets.upload.label')}</Button>}
    </AntdUpload>
  )
}

export default Upload
