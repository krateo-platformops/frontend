import { Alert, Button, Card, Flex, ConfigProvider, Form, Layout, Menu, Tag, Typography, theme as antdTheme } from 'antd'
import type { FormInstance } from 'antd'

import { useThemeModeOrLight } from '../../context/ThemeModeContext'
import { getLocale, resolveMessage, t, useLocale } from '../../i18n'
import { contrastRatio, opaqueOver } from '../../theme/contrast'
import { tagStyleIn } from '../../theme/palette'
import { themeSeedTokens, usableInMode } from '../../theme/themeSeeds'
import { spacing } from '../../theme/tokens'
import type { WidgetProps } from '../../types/Widget'

import { resolveTheme, THEME_FIELDS } from './themeDefaults'
import styles from './ThemePreview.module.css'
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

/** The four saved colours that are made for one side, with the name the form gives each. */
const SIDED = [
  { field: 'colorBgContainer', label: 'app.widgets.theme-preview.unused-card' },
  { field: 'colorBgLayout', label: 'app.widgets.theme-preview.unused-page' },
  { field: 'colorBorder', label: 'app.widgets.theme-preview.unused-border' },
  { field: 'colorText', label: 'app.widgets.theme-preview.unused-text' },
] as const

const isHeld = (values: Record<string, unknown> | undefined, field: keyof typeof THEME_FIELDS): boolean => {
  const held = values?.[THEME_FIELDS[field]]
  return typeof held === 'string' && held.trim() !== ''
}

/**
 * `contrastCheck`: what the text colour reads like on the card and on the page, from the values the
 * Form holds (defaults where it holds none), said under the sample before the theme is saved. A pair
 * under AA is a warning, not a block: the person may mean it.
 */
const Contrast = ({ values }: { values: Record<string, unknown> | undefined }) => {
  const { mode, theme } = resolveTheme(values, useThemeModeOrLight(), true)
  // The ratio as the viewer writes numbers ("1,2" in Italian), to one decimal.
  const oneDecimal = new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 })
  const pairs = [
    { ground: theme.colorBgContainer, ink: theme.colorText, key: 'colorBgContainer' as const, pair: t('app.widgets.theme-preview.contrast-card') },
    { ground: theme.colorBgLayout, ink: theme.colorText, key: 'colorBgLayout' as const, pair: t('app.widgets.theme-preview.contrast-page') },
    // The selected menu row is said where the person saved its background: with their own text, or with the one chosen for them.
    ...(isHeld(values, 'itemSelectedBg') ? [{ ground: theme.itemSelectedBg, ink: theme.itemSelectedColor, key: undefined, pair: t('app.widgets.theme-preview.contrast-menu') }] : []),
  ].flatMap(({ ground, ink, key, pair }) => {
    // A ground of the other mode's side is not drawn in this mode: nothing is said about a pair nobody will see.
    if (key && !usableInMode(mode, key, ground)) { return [] }
    const ratio = ratioOf(ink, ground)
    return ratio === undefined ? [] : [{ pair, ratio }]
  })
  // A saved page, card, border or text colour of the other side is not used in the mode shown: said under the sample, one line each.
  const unused = SIDED.filter(({ field }) => {
    const held = values?.[THEME_FIELDS[field]]
    return typeof held === 'string' && !usableInMode(mode, field, held.trim())
  })
  return (
    <Flex data-testid='theme-contrast' gap={spacing.sm} style={{ marginTop: spacing.sm }} vertical>
      {unused.map(({ field, label }) => (
        <Typography.Paragraph key={field} role='status' type='secondary'>
          <Typography.Text strong>{t(label)}</Typography.Text> {mode === 'dark' ? t('app.widgets.theme-preview.colour-not-in-dark') : t('app.widgets.theme-preview.colour-not-in-light')}
        </Typography.Paragraph>
      ))}
      {pairs.map(({ pair, ratio }) => (ratio >= AA_RATIO
        ? <Typography.Paragraph key={pair} role='status' type='secondary'>{t('app.widgets.theme-preview.contrast-pass', { pair, ratio: oneDecimal.format(ratio) })}</Typography.Paragraph>
        : <Alert key={pair} role='status' showIcon title={t('app.widgets.theme-preview.contrast-fail', { pair, ratio: oneDecimal.format(ratio) })} type='warning' />))}
    </Flex>
  )
}

/*
 * The sample's sidebar sizes itself from its labels (ThemePreview.module.css `.sider`): as wide as the longest label needs, at
 * least 96px and at most 168px, past which a label is cut with an ellipsis. The browser measures the real text, so another
 * language or face needs no allowance here. It sits in a column that can be as narrow as a quarter of a page with the
 * Agentiko rail open, so the cap leaves the card room to read.
 */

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
  const { brandInk, mode, theme } = resolveTheme(values, useThemeModeOrLight())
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
        // The same mapping from values to antd tokens the page uses for a saved Theme.
        token: themeSeedTokens(theme),
      }}
    >
      {/* The page's own stylesheet gives every `.ant-layout` the PAGE's background and text colour, so a sample of the other mode
          (a dark theme on a light page) drew its card and heading in one mode and its ground in another: both are the sample's. */}
      <Layout data-testid='theme-preview' style={{ background: theme.colorBgLayout, color: theme.colorText }}>
        {/* The one inline style: the sidebar's own gradient, a value the Theme sets. */}
        <Sider className={styles.sider} role='presentation' style={{ background: `linear-gradient(180deg, ${theme.sidebarStart}, ${theme.sidebarEnd})` }} theme='dark' width='max-content'>
          {brand ? <Typography.Text strong style={{ color: brandInk, display: 'block', padding: `${spacing.smd}px ${spacing.sm}px` }}>{brand}</Typography.Text> : null}
          <Menu items={items} mode='inline' selectedKeys={typeof selectedIndex === 'number' ? [String(selectedIndex)] : []} theme='dark' />
        </Sider>
        <div style={{ color: theme.colorText, flex: 'auto', minWidth: 0, padding: spacing.smd }}>
          {heading ? <Typography.Text strong style={{ display: 'block', marginBottom: spacing.sm }}>{heading}</Typography.Text> : null}
          <Card size='small'>
            {body ? <Typography.Paragraph>{body}</Typography.Paragraph> : null}
            {/* A status, drawn as the page draws one: in the status colour, which a Theme does not set, and not in the main colour. */}
            {tag ? <Tag style={tagStyleIn(mode, 'success')}>{tag}</Tag> : null}
            {/* The label wraps in a narrow column: a button of one line ran out of the card. The minimum keeps a one-line button at its height. */}
            {buttonLabel ? <div><Button style={{ height: 'auto', maxWidth: '100%', minHeight: 32, paddingBlock: spacing.xxs, whiteSpace: 'normal' }} type='primary'>{buttonLabel}</Button></div> : null}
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
