import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { Button, Empty, Result, Skeleton } from 'antd'
import { dump } from 'js-yaml'
import { useMemo, useState } from 'react'
import { CopyToClipboard } from 'react-copy-to-clipboard-ts'

import SyntaxHighlighter from '../../components/CodeHighlighter'
import ScrollRegion from '../../components/ScrollRegion'
import { useStaleAnswer } from '../../context/StaleAnswerContext'
import { useThemeMode } from '../../context/ThemeModeContext'
import { useTranslation } from '../../i18n'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import { syntaxTheme } from '../../theme/syntaxTheme'
import type { WidgetProps } from '../../types/Widget'

import styles from './YamlViewer.module.css'
import type { YamlViewer as WidgetType } from './YamlViewer.type'

export type YamlViewerWidgetData = WidgetType['spec']['widgetData']

const YamlViewer = ({ uid, widgetData }: WidgetProps<YamlViewerWidgetData>) => {
  const { t } = useTranslation()
  const { json } = widgetData
  const { mode } = useThemeMode()
  // The previous selection's answer: nobody knows yet whether the new one is empty, so nothing says it is.
  const stale = useStaleAnswer()

  const [isCopied, setIsCopied] = useState(false)

  const { error, isEmpty, yamlString } = useMemo(() => {
    if (!json?.trim()) { return { error: null, isEmpty: true, yamlString: '' } }

    try {
      const parsedJson = JSON.parse(json) as unknown
      // `dump` ends with a newline: shown, it would be a last empty numbered line (and copied, a stray blank one).
      return { error: null, yamlString: dump(parsedJson).replace(/\n+$/, '') }
    } catch (error) {
      return {
        error: `Error while parsing JSON data: ${error as string}`,
        isEmpty: false,
        yamlString: '',
      }
    }
  }, [json])

  if (isEmpty) {
    return (
      <div className={styles.container}>
        {stale
          ? <Skeleton active paragraph={{ rows: 2 }} title={false} />
          : <Empty description={t('app.widgets.yaml.none')} image={Empty.PRESENTED_IMAGE_SIMPLE} />}
      </div>
    )
  }

  if (error) {
    return (
      <div className={styles.container}>
        <Result status='error' subTitle={error} title={t('app.widgets.yaml.error')} />
      </div>
    )
  }

  return (
    <div className={styles.container} key={uid}>
      <ScrollRegion className={styles.codeViewer} label={t('app.widgets.yaml.region')}>
        <div className={styles.button}>
          {isCopied && t('app.widgets.markdown.copied')}

          <CopyToClipboard
            onCopy={() => {
              setIsCopied(true)
              setTimeout(() => setIsCopied(false), 2500)
            }}
            text={yamlString}
          >
            <Button aria-label={t('app.widgets.yaml.copy')} icon={<FontAwesomeIcon icon={['fas', 'copy'] as IconProp} />} size='large' />
          </CopyToClipboard>
        </div>

        {/* Non-antd: react-syntax-highlighter — antd has no code/syntax component (see docs/widget-authoring.md). */}
        {/* lineProps: a block line keeps its spaces when it wraps — see BLOCK_LINE in Agentiko/previewSurface.tsx. */}
        <SyntaxHighlighter
          label={t('app.widgets.yaml.region')}
          language='yaml'
          lineProps={{ style: { display: 'block' } }}
          showLineNumbers={yamlString.includes('\n')}
          style={syntaxTheme(mode)}
          wrapLines
          wrapLongLines
        >
          {yamlString}
        </SyntaxHighlighter>
      </ScrollRegion>
    </div>
  )
}

export default YamlViewer
