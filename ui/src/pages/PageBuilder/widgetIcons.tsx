/**
 * One glyph per widget kind, for the palette and anywhere else that lists kinds.
 *
 * ANTD ICONS, NOT THE AGENTIKO STROKE SET, and that is a deliberate reading of two existing
 * vocabularies rather than a third. `components/Agentiko/icons.tsx` says why it exists — "not antd
 * icons — these carry the exact petrol line weight/shape" — and it is Agentiko RAIL chrome. The
 * builder's own vocabulary is already antd: ObjectTreePanel draws every one of its actions with
 * them. The palette lives in the builder, so it speaks the builder's language.
 *
 * The widgets themselves mirror antd, so using antd's own glyph for the thing it mirrors is the
 * consistent choice: a Table widget gets antd's table icon because it renders antd's table.
 *
 * ONE MAP, ON PURPOSE. Iconography is the kind of decision that gets revised after someone sees it,
 * so every glyph is picked here and nowhere else — changing the whole set is editing this file.
 *
 * Keyed by CRD PLURAL, because that is the identifier that travels: `resourcesRefs[].resource`, the
 * `allowedResources` enum and `placeableWidgets` all speak plurals. Layout kinds are listed by
 * their plural too (LAYOUT_KINDS maps Card -> cards), so a Card container and a Card widget share a
 * glyph — which is right, since they are the same kind.
 */
import {
  ApartmentOutlined,
  AppstoreAddOutlined,
  BarChartOutlined,
  BgColorsOutlined,
  CalendarOutlined,
  CheckCircleOutlined,
  CheckSquareOutlined,
  CodeOutlined,
  DownOutlined,
  DownSquareOutlined,
  EditOutlined,
  EllipsisOutlined,
  EyeOutlined,
  FilterOutlined,
  FormOutlined,
  HistoryOutlined,
  LoadingOutlined,
  MenuOutlined,
  MinusOutlined,
  OrderedListOutlined,
  PartitionOutlined,
  PictureOutlined,
  PieChartOutlined,
  ProfileOutlined,
  QrcodeOutlined,
  RightOutlined,
  SlidersOutlined,
  SplitCellsOutlined,
  SwapOutlined,
  SwitcherOutlined,
  TagOutlined,
  UploadOutlined,
  WarningOutlined,
  AppstoreOutlined,
  BorderOutlined,
  ColumnHeightOutlined,
  ColumnWidthOutlined,
  FieldNumberOutlined,
  FileMarkdownOutlined,
  FontSizeOutlined,
  LayoutOutlined,
  LineChartOutlined,
  PicCenterOutlined,
  TableOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons'
import type { ComponentType } from 'react'

/** CRD plural -> glyph. */
/**
 * Sorted, not grouped by layout/content — the lint enforces ascending keys, and a reader looking up
 * one plural is better served by a findable list than by a taxonomy.
 *
 * A container's glyph shows its AXIS where it has one (rows wide, cols tall), because that is the
 * only thing distinguishing a Row from a Col at a glance and the words do not help someone new.
 */
const BY_PLURAL: Readonly<Record<string, ComponentType>> = {
  alerts: WarningOutlined,
  badges: TagOutlined,
  barcharts: BarChartOutlined,
  breadcrumbs: RightOutlined,
  buttongroups: AppstoreAddOutlined,
  buttons: BorderOutlined,
  cards: BorderOutlined,
  checkboxes: CheckSquareOutlined,
  // A disclosure: the panel's header opens and folds its body.
  collapses: DownSquareOutlined,
  colorpickers: BgColorsOutlined,
  cols: ColumnHeightOutlined,
  datepickers: CalendarOutlined,
  descriptions: ProfileOutlined,
  dividers: MinusOutlined,
  // The overflow menu: the same ellipsis its trigger draws.
  dropdowns: EllipsisOutlined,
  fileinputs: UploadOutlined,
  filters: FilterOutlined,
  flexes: LayoutOutlined,
  flowcharts: PartitionOutlined,
  forms: FormOutlined,
  images: PictureOutlined,
  inputnumbers: FieldNumberOutlined,
  inputs: EditOutlined,
  layouts: LayoutOutlined,
  linecharts: LineChartOutlined,
  listies: UnorderedListOutlined,
  markdowns: FileMarkdownOutlined,
  menus: MenuOutlined,
  pageheaders: FontSizeOutlined,
  paragraphs: FontSizeOutlined,
  piecharts: PieChartOutlined,
  progresses: LoadingOutlined,
  qrcodes: QrcodeOutlined,
  radios: CheckCircleOutlined,
  rangepickers: CalendarOutlined,
  results: CheckCircleOutlined,
  rows: ColumnWidthOutlined,
  segmenteds: SwitcherOutlined,
  selects: DownOutlined,
  sliders: SlidersOutlined,
  splitters: SplitCellsOutlined,
  statistics: FieldNumberOutlined,
  steps: OrderedListOutlined,
  switches: SwapOutlined,
  tables: TableOutlined,
  tabs: PicCenterOutlined,
  tags: TagOutlined,
  themepreviews: EyeOutlined,
  themes: BgColorsOutlined,
  timelines: HistoryOutlined,
  trees: ApartmentOutlined,
  uploads: UploadOutlined,
  yamlviewers: CodeOutlined,
}

/**
 * The glyph for a plural, or a neutral one.
 *
 * A widget kind this build has never heard of is a REAL case, not a defensive branch: the widget
 * registry grows without the builder being rebuilt, so an unknown plural means "newer than me",
 * and drawing a generic block is better than drawing nothing and leaving a ragged row.
 *
 * THE FALLBACK MUST STAY AN EXCEPTION, which it had stopped being. The map covered eleven plurals;
 * the palette now offers forty-four kinds, so thirty-three rows drew the SAME generic block. A
 * glyph column identical on three quarters of its rows is worse than no glyph column at all,
 * because it implies a distinction it is not making — the eye reads "these are alike" and they are
 * not. Repeats between related kinds are deliberate and honest (a RangePicker is a DatePicker over
 * two dates); an accidental repeat across unrelated ones is the thing being avoided.
 */
export const iconForResource = (resource: string | null | undefined): ComponentType =>
  (resource ? BY_PLURAL[resource] ?? AppstoreOutlined : AppstoreOutlined)

/** Exported for the test that asserts every kind the builder can place has a glyph. */
export const KNOWN_ICON_PLURALS = Object.keys(BY_PLURAL)
