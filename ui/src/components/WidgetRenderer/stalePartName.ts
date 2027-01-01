import { type AppMessageKey, t } from '../../i18n'

/** What a part without a title or a label of its own is called when a mark names it. */
const NOUNS: Record<string, AppMessageKey> = {
  Alert: 'app.widgets.stale-serve.part.notice',
  BarChart: 'app.widgets.stale-serve.part.chart',
  Descriptions: 'app.widgets.stale-serve.part.details',
  FlowChart: 'app.widgets.stale-serve.part.chart',
  Form: 'app.widgets.stale-serve.part.form',
  LineChart: 'app.widgets.stale-serve.part.chart',
  Listy: 'app.widgets.stale-serve.part.list',
  Markdown: 'app.widgets.stale-serve.part.text',
  Paragraph: 'app.widgets.stale-serve.part.text',
  PieChart: 'app.widgets.stale-serve.part.chart',
  Table: 'app.widgets.stale-serve.part.table',
  Timeline: 'app.widgets.stale-serve.part.list',
}

/** A part's name for a person: its own title or label in quotes, else what it is ("the table"). A text with a token in braces is not one yet. */
export const stalePartName = (kind: string, data: { label?: unknown; title?: unknown } | undefined): string => {
  const own = [data?.title, data?.label].find((text): text is string => typeof text === 'string' && text.trim() !== '' && !text.includes('{'))
  return own ? `“${own.trim()}”` : t(NOUNS[kind] ?? 'app.widgets.stale-serve.part.other')
}
