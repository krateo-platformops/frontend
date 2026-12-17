import { Alert, Button, Card, Flex, ConfigProvider, Form, Layout, Menu, Tag, Typography, theme as antdTheme } from 'antd'
import type { FormInstance } from 'antd'

import { useThemeModeOrLight } from '../../context/ThemeModeContext'
import { getLocale, resolveMessage, t, useLocale } from '../../i18n'
import { contrastRatio, opaqueOver } from '../../theme/contrast'
import { spacing } from '../../theme/tokens'
import type { WidgetProps } from '../../types/Widget'

import { resolveTheme } from './themeDefaults'
import type { ThemePreview as WidgetType } from './ThemePreview.type'

export type ThemePreviewWidgetData = WidgetType['spec']['widgetData']

const { Sider } = Layout

/** WCAG 2.x AA for normal-size text. */
const AA_RATIO = 4.5

/**
 * The text colour on the ground it is read on, as a ratio shown to one decimal and cut down, never up: a
 * ratio of 4.46 shown as "4.5" beside "below 4.5" would contradict itself. A colour the check cannot read
 * (a name, a function) leaves the pair out: nothing is said about what is not measured.
 */
const ratioOf = (text: string, ground: string): number | undefined => {
  try {
    const opaqueGround = opaqueOver(ground, '#ffffff')
    return Math.floor(contrastRatio(opaqueOver(text, opaqueGround), opaqueGround) * 10) / 10
  } catch {
    return undefined
  }
}

/**
 * `contrastCheck`: what the text colour reads like on the card and on the page, from the values the
 * Form holds (defaults where it holds none), said under the sample before the theme is saved. A pair
 * under AA is a warning, not a block: the person may mean it.
 */
const Contrast = ({ values }: { values: Record<string, unknown> | undefined }) => {
  const { theme } = resolveTheme(values, useThemeModeOrLight())
  // The ratio as the viewer writes numbers ("1,2" in Italian), to one decimal.
  const oneDecimal = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 })
  const pairs = [
    { ground: theme.colorBgContainer, pair: t('app.widgets.theme-preview.contrast-card') },
    { ground: theme.colorBgLayout, pair: t('app.widgets.theme-preview.contrast-page') },
  ].flatMap(({ ground, pair }) => {
    const ratio = ratioOf(theme.colorText, ground)
    return ratio === undefined ? [] : [{ pair, ratio }]
  })
  return (
    <Flex data-testid='theme-contrast' gap={spacing.sm} style={{ marginTop: spacing.sm }} vertical>
      {pairs.map(({ pair, ratio }) => (ratio >= AA_RATIO
        ? <Typography.Paragraph key={pair} role='status' type='secondary'>{t('app.widgets.theme-preview.contrast-pass', { pair, ratio: oneDecimal.format(ratio) })}</Typography.Paragraph>
        : <Alert key={pair} role='status' showIcon title={t('app.widgets.theme-preview.contrast-fail', { pair, ratio: oneDecimal.format(ratio) })} type='warning' />))}
    </Flex>
  )
}

/**
 * The sample's sidebar, in px, at the least. It sits in a column that can be as narrow as a quarter of a page with the
 * Agentiko rail open, so the sidebar leaves the card room to read: at 132 px the card beside it was a few
 * letters wide. antd's menu rows are tightened to match (below).
 */
const SIDER_WIDTH = 96

/** The most the sidebar grows to hold its labels: past it a label is cut, and the card keeps its room. */
const SIDER_MAX_WIDTH = 168

/** An average glyph of the portal's face, in em: the labels are measured by their length, as the table columns are. */
const LABEL_GLYPH_EM = 0.6

/**
 * The sidebar's width for its labels: as wide as the longest one needs (its text and the menu row's own margin and
 * padding on both sides), never below SIDER_WIDTH and never past SIDER_MAX_WIDTH. A label in another language is
 * longer or shorter ("Compositions" and "Composition" are not the same width), and a fixed width cut the longer
 * ones to "Compo…".
 */
export const siderWidthFor = (labels: readonly string[], fontSize: number): number => {
  const longest = Math.max(0, ...labels.map((label) => label.length))
  const wanted = Math.ceil(longest * fontSize * LABEL_GLYPH_EM) + 2 * (spacing.xs + spacing.sm)
  return Math.min(SIDER_MAX_WIDTH, Math.max(SIDER_WIDTH, wanted))
}

/**
 * The sample, drawn in the values it is given: antd components under a ConfigProvider, nothing of its own.
 *
 * It is a picture of the portal, not a page: antd's Content renders a `<main>`, so the content column is a
 * plain div (the page would hold a second `<main>` landmark inside its own), and its Sider an `<aside>`
 * given `role='presentation'`. The sample's heading is plain text for the same reason: a heading here would
 * sit in the page's outline out of order.
 */
const Sample = ({ values, widgetData }: { values: Record<string, unknown> | undefined; widgetData: ThemePreviewWidgetData }) => {
  const { body, brand, buttonLabel, heading, menuItemKeys, menuItems, selectedIndex, tag } = widgetData
  const { mode, theme } = resolveTheme(values, useThemeModeOrLight())
  // The labels in the viewer's language: the catalog's text for the key at the same position, else the label as written.
  const locale = useLocale()
  const items = (menuItems ?? []).map((label, index) => {
    const key = menuItemKeys?.[index]
    return { key: String(index), label: key ? resolveMessage(key, { literal: label, locale }) : label }
  })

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
      {/* The page's own stylesheet gives every `.ant-layout` the PAGE's background and text colour, so a sample of the other mode
          (a dark theme on a light page) drew its card and heading in one mode and its ground in another: both are the sample's. */}
      <Layout data-testid='theme-preview' style={{ background: theme.colorBgLayout, color: theme.colorText }}>
        {/* The one inline style: the sidebar's own gradient, a value the Theme sets. */}
        <Sider role='presentation' style={{ background: `linear-gradient(180deg, ${theme.sidebarStart}, ${theme.sidebarEnd})` }} theme='dark' width={siderWidthFor(items.map(({ label }) => label), theme.fontSize)}>
          {brand ? <Typography.Text strong style={{ color: theme.itemSelectedColor, display: 'block', padding: `${spacing.smd}px ${spacing.sm}px` }}>{brand}</Typography.Text> : null}
          <Menu items={items} mode='inline' selectedKeys={typeof selectedIndex === 'number' ? [String(selectedIndex)] : []} theme='dark' />
        </Sider>
        <div style={{ color: theme.colorText, flex: 'auto', minWidth: 0, padding: spacing.smd }}>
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

/** The sample, and under it the contrast check where the widget asks for it. */
const Drawn = ({ values, widgetData }: { values: Record<string, unknown> | undefined; widgetData: ThemePreviewWidgetData }) => (
  <>
    <Sample values={values} widgetData={widgetData} />
    {widgetData.contrastCheck ? <Contrast values={values} /> : null}
  </>
)

/** Watches the enclosing Form: re-renders on every value it holds changing. */
const Watching = ({ form, widgetData }: { form: FormInstance; widgetData: ThemePreviewWidgetData }) => {
  const values = Form.useWatch([], form) as Record<string, unknown> | undefined
  return <Drawn values={values} widgetData={widgetData} />
}

/**
 * A sample of the portal in the Theme the surrounding Form currently holds. Outside a Form it draws the
 * portal's defaults. It reads the Form's live values (antd `Form.useWatch`) under the Theme's own field
 * paths, so a Form of fields named `token.colorPrimary`, `custom.sidebar.bgGradientStart` and so on
 * needs no wiring: the preview follows every keystroke without a request.
 */
const ThemePreview = ({ widgetData }: WidgetProps<ThemePreviewWidgetData>) => {
  const form = Form.useFormInstance() as FormInstance | undefined
  return form ? <Watching form={form} widgetData={widgetData} /> : <Drawn values={undefined} widgetData={widgetData} />
}

export default ThemePreview
