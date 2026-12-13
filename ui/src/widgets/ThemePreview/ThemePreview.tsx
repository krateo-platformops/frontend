import { Button, Card, ConfigProvider, Form, Layout, Menu, Tag, Typography, theme as antdTheme } from 'antd'
import type { FormInstance } from 'antd'

import { useThemeModeOrLight } from '../../context/ThemeModeContext'
import { spacing } from '../../theme/tokens'
import type { WidgetProps } from '../../types/Widget'

import { resolveTheme } from './themeDefaults'
import type { ThemePreview as WidgetType } from './ThemePreview.type'

export type ThemePreviewWidgetData = WidgetType['spec']['widgetData']

const { Sider } = Layout

/**
 * The sample's sidebar, in px. It sits in a column that can be as narrow as a quarter of a page with the
 * Agentiko rail open, so the sidebar leaves the card room to read: at 132 px the card beside it was a few
 * letters wide. antd's menu rows are tightened to match (below).
 */
const SIDER_WIDTH = 96

/**
 * The sample, drawn in the values it is given: antd components under a ConfigProvider, nothing of its own.
 *
 * It is a picture of the portal, not a page: antd's Content renders a `<main>`, so the content column is a
 * plain div (the page would hold a second `<main>` landmark inside its own), and its Sider an `<aside>`
 * given `role='presentation'`. The sample's heading is plain text for the same reason: a heading here would
 * sit in the page's outline out of order.
 */
const Sample = ({ values, widgetData }: { values: Record<string, unknown> | undefined; widgetData: ThemePreviewWidgetData }) => {
  const { body, brand, buttonLabel, heading, menuItems, selectedIndex, tag } = widgetData
  const { mode, theme } = resolveTheme(values, useThemeModeOrLight())
  const items = (menuItems ?? []).map((label, index) => ({ key: String(index), label }))

  return (
    <ConfigProvider
      theme={{
        algorithm: mode === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        components: {
          Menu: {
            darkItemBg: 'transparent',
            darkItemColor: theme.itemColor,
            darkItemHoverBg: 'transparent',
            darkItemHoverColor: theme.itemHoverColor,
            darkItemSelectedBg: theme.itemSelectedBg,
            darkItemSelectedColor: theme.itemSelectedColor,
            itemMarginInline: spacing.xs,
            itemPaddingInline: spacing.sm,
          },
        },
        token: {
          colorBgContainer: theme.colorBgContainer,
          colorBgLayout: theme.colorBgLayout,
          colorBorder: theme.colorBorder,
          colorPrimary: theme.colorPrimary,
          colorText: theme.colorText,
          fontFamily: theme.fontFamily,
          fontSize: theme.fontSize,
        },
      }}
    >
      <Layout data-testid='theme-preview'>
        {/* The one inline style: the sidebar's own gradient, a value the Theme sets. */}
        <Sider role='presentation' style={{ background: `linear-gradient(180deg, ${theme.sidebarStart}, ${theme.sidebarEnd})` }} theme='dark' width={SIDER_WIDTH}>
          {brand ? <Typography.Text strong style={{ color: theme.itemSelectedColor, display: 'block', padding: `${spacing.smd}px ${spacing.sm}px` }}>{brand}</Typography.Text> : null}
          <Menu items={items} mode='inline' selectedKeys={typeof selectedIndex === 'number' ? [String(selectedIndex)] : []} theme='dark' />
        </Sider>
        <div style={{ flex: 'auto', minWidth: 0, padding: spacing.smd }}>
          {heading ? <Typography.Text strong style={{ display: 'block', marginBottom: spacing.sm }}>{heading}</Typography.Text> : null}
          <Card size='small'>
            {body ? <Typography.Paragraph>{body}</Typography.Paragraph> : null}
            {tag ? <Tag color={theme.colorPrimary}>{tag}</Tag> : null}
            {buttonLabel ? <div><Button type='primary'>{buttonLabel}</Button></div> : null}
          </Card>
        </div>
      </Layout>
    </ConfigProvider>
  )
}

/** Watches the enclosing Form: re-renders on every value it holds changing. */
const Watching = ({ form, widgetData }: { form: FormInstance; widgetData: ThemePreviewWidgetData }) => {
  const values = Form.useWatch([], form) as Record<string, unknown> | undefined
  return <Sample values={values} widgetData={widgetData} />
}

/**
 * A sample of the portal in the Theme the surrounding Form currently holds. Outside a Form it draws the
 * portal's defaults. It reads the Form's live values (antd `Form.useWatch`) under the Theme's own field
 * paths, so a Form of fields named `token.colorPrimary`, `custom.sidebar.bgGradientStart` and so on
 * needs no wiring: the preview follows every keystroke without a request.
 */
const ThemePreview = ({ widgetData }: WidgetProps<ThemePreviewWidgetData>) => {
  const form = Form.useFormInstance() as FormInstance | undefined
  return form ? <Watching form={form} widgetData={widgetData} /> : <Sample values={undefined} widgetData={widgetData} />
}

export default ThemePreview
