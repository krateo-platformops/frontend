/**
 * What each widget kind may hold: the `allowedResources` enum on its CRD, BY ROLE.
 *
 * This is the kind-level half of containment. It answers "can this kind ever hold that?". The
 * instance-level half stays where it was: a CR's own `allowedResources` says what that one slot is
 * for, and rule X5 checks its real children against it.
 *
 * ONE TABLE, AND THE GENERAL LISTS ARE DERIVED. The per-widget enums that used to sit in the schemas
 * failed by drifting: six frozen lists, one edit per new widget, and `Menu` naming two retired kinds
 * and nothing it held. So nothing here enumerates the general case: a general layout takes every
 * widget plural the CRDs declare, minus `NOT_A_CHILD`, and a new widget joins by existing. Only a
 * purpose-built kind lists anything, because only there is the narrowness the point.
 *
 * BY ROLE, NOT BY USAGE. Live usage is a floor, not a design: a Flex holds 25 plurals today and
 * nothing is wrong with one holding a QR code. A list of what happens to be in use would refuse
 * valid pages until a CRD release. Upstream's lists had the same shape: Row, Column, Page and
 * TabList took nearly every content widget, while NavMenu and RoutesLoader took one.
 *
 * RETIRED PLURALS STAY ON THE GENERAL KINDS. A live CR naming one has to stay writable, and they
 * cost a few enum values (see LEGACY_ALLOWED_RESOURCES in gen-crds.ts).
 */

/** Holds any widget. Real usage says so, and a layout has no business deciding its content. */
export const GENERAL_LAYOUTS: readonly string[] = ['Card', 'Col', 'Collapse', 'Flex', 'Row', 'Splitter', 'Steps', 'Tabs', 'Timeline']

/** In the vocabulary, but never a child: a `Layout` is a page's shell and a `Theme` renders nothing. */
export const NOT_A_CHILD: readonly string[] = ['layouts', 'themes']

const INPUT_WIDGETS = [
  'checkboxes', 'colorpickers', 'datepickers', 'inputnumbers', 'inputs', 'radios', 'rangepickers', 'selects', 'sliders', 'switches',
]

/** Each exists for one job, so its list IS the rule. Every value is checked at generation. */
export const PURPOSE_BUILT: Readonly<Record<string, readonly string[]>> = {
  ButtonGroup: ['buttons'],
  // An overflow menu (the "⋯" of a page header): it holds actions and nothing else.
  Dropdown: ['buttons'],
  Filters: INPUT_WIDGETS,
  // A composable Form lays its fields out: `rows` hold the columns the fields sit in, beside whatever the
  // page draws from the form's live values (the Settings theme form puts a preview beside its fields).
  // A Result a submit answers with (`result.items`) holds the follow-up that belongs to that outcome: a text, a link-bearing Markdown, a Button, or a Form of its own ("get a new link").
  Form: [...INPUT_WIDGETS, 'fileinputs', 'rows', 'uploads', 'buttons', 'forms', 'markdowns', 'paragraphs'],
  // `navmenuitems` and `pages` are retired, and stay for the reason above.
  Menu: ['flexes', 'navmenuitems', 'pages'],
  PageHeader: ['buttongroups', 'buttons', 'flexes'],
  // Table cells (`kind: widget`). Tables resolve these through `columns`/`dataSource`, not `items`.
  Table: [
    'barcharts', 'buttongroups', 'buttons', 'filters', 'flowcharts', 'linecharts', 'markdowns', 'paragraphs',
    'piecharts', 'rangepickers', 'yamlviewers',
  ],
}

/**
 * Their `items` are plain data (a crumb's title, a label/value pair, a tree node), so they resolve no children
 * and a declaration on them could only mislead. They carry no `allowedResources` at all.
 */
export const HOLDS_NOTHING: readonly string[] = ['Breadcrumb', 'Descriptions', 'Tree']

/**
 * The enum for one container kind. Throws rather than guessing, because a wrong list here is a valid
 * CRD that refuses real pages: a new container has to be given a role, and a purpose-built list may
 * only name what exists.
 */
export const containmentFor = (kind: string, vocabulary: readonly string[]): string[] => {
  if (GENERAL_LAYOUTS.includes(kind)) {
    return vocabulary.filter((plural) => !NOT_A_CHILD.includes(plural))
  }
  const list = PURPOSE_BUILT[kind]
  if (!list) {
    throw new Error(`${kind} declares allowedResources but has no role: add it to scripts/containment.ts`)
  }
  const unknown = list.filter((plural) => !vocabulary.includes(plural))
  if (unknown.length) {
    throw new Error(`${kind} lists ${unknown.join(', ')}, which no widget CRD declares`)
  }
  return [...list].sort()
}

/** What gen-crds writes on `allowedResources`, in place of the schema file's text. */
export const ALLOWED_RESOURCES_DESCRIPTION = 'the resource plurals this container may hold as children. The enum is what this KIND can ever hold, by role. WHICH of them this instance accepts is its own declaration, checked against its real children by the X5 lint. Empty means unconstrained.'
