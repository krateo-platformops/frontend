import { t } from '../i18n'

/**
 * What a pager says beside its pages: the rows on this page and how many there are, "1–15 of 94"
 * (UX audit PAG-1). A pager showed only page numbers, so nobody could tell how much there was; a
 * table had no total at all. The Table and the List pass it to antd as `showTotal`, the pager's own
 * slot, and both hide the pager when everything fits on one page.
 *
 * The words and the number format are the catalog's (`app.common.pager.range`), so an Italian page reads
 * "1–15 di 94" with Italian digit grouping. antd's own pager text (previous, next, page size) follows the
 * ConfigProvider locale, which ThemeModeContext sets from the viewer's language.
 */
export const pagerRange = (total: number, [from, to]: [number, number]): string =>
  t('app.common.pager.range', { from, to, total })
