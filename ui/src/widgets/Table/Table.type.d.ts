export interface Table {
  /**
   * Widget API version.
   */
  version: string
  /**
   * Table displays structured data with customizable columns and pagination
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * The properties Table renders. Where Table wraps an antd component these are antd's own prop names, so antd's documentation for that component describes them.
     */
    widgetData: {
      /**
       * a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and gives the count only when it is exact and more than none, so 15 minutes is never 0 hours; `{source:<field>|duration}` gives the finished length in the language of the viewer, in the largest of hours, minutes and seconds that holds it exactly, for a message that takes it as one argument) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing.
       */
      publicSource?: {
        /**
         * an absolute path of this origin, e.g. `/request-access/api/v1/config`
         */
        path: string
        /**
         * numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off.
         */
        fill?: {
          /**
           * dot-path inside widgetData to write, e.g. `submitCooldown.seconds`
           */
          forPath: string
          /**
           * the field of the source's JSON (a dotted path) whose number goes there
           */
          source: string
        }[]
      }
      /**
       * show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden.
       */
      visibleWhenSource?: {
        /**
         * the field of the source's JSON, as a dotted path
         */
        field: string
        /**
         * the value the field must equal, exactly (`true`, `24`, `"enabled"`)
         */
        equals: boolean | number | string
      }
      /**
       * the list of resources that are allowed to be children of this widget or referenced by it
       */
      allowedResources: string[]
      /**
       * configuration of the table's columns
       */
      columns: {
        /**
         * the color of the value (or the icon) to be represented. These are KRATEO PALETTE names resolved through the shared palette — not antd presets. The same name on a Button takes antd's vocabulary instead and renders a different shade.
         */
        color?:
          | 'success'
          | 'warning'
          | 'error'
          | 'info'
          | 'primary'
          | 'gray'
          | 'faint'
          | 'green'
          | 'orange'
          | 'red'
          | 'blue'
          | 'violet'
          | 'cyan'
          | 'magenta'
          | 'olive'
          | 'slate'
          | 'gold'
          | 'amber'
          | 'teal'
          | 'darkBlue'
        /**
         * column header label
         */
        title: string
        /**
         * the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown.
         */
        titleParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it.
         */
        titleKey?: string
        /**
         * optional: makes this column sort on the SERVER. A header click (ascending, descending, off) writes the URL query `sort=<sortKey>` and `order=asc|desc` (both removed when sorting is turned off), which reach the data source as `extras.sort` and `extras.order`; the RESTAction orders the rows and the pager returns to page 1, so the order holds across every page rather than inside the one on screen. The Table does not sort those rows itself, and the header shows the order the URL names. Without `sortKey` the column keeps the sort it has always had, over the rows on the page; a server sort and a page sort are never active together. One server-sorted order per page: a second Table with `sortKey` on the same page reads the same `sort` and `order`, so the two would sort together.
         */
        sortKey?: string
        /**
         * optional: `false` takes this column out of sorting: its header has no sort control and a click on it sorts nothing, over the rows on the page or on the server (with `sortKey`, `sortable: false` wins). Unset or `true`: the column sorts as it always has, over the rows on the page (or on the server with `sortKey`). For a column whose rows have no order worth reading (a free-text note, a row of actions).
         */
        sortable?: boolean
        /**
         * key used to extract the value from row data
         */
        valueKey: string
        /**
         * antd Table column width — a pixel number, or any CSS length string. Mirrors antd ColumnType.width. Optional: omitted, antd sizes the column as it does today.
         */
        width?: number | string
        /**
         * optional: pin the column to that edge while the table scrolls sideways (antd's column `fixed`), so the column that names the row stays in view; an edge shadow appears on it, only while columns lie beyond it, as the cue that the table scrolls. It has no effect while the table does not scroll sideways. With `sizeToContent` the column is pinned at its measured width; with `minWidth` and an ellipsis the column keeps its floor and still truncates; in a long list that draws only the rows on screen it works the same. Several columns may be pinned to one edge, and the actions column of `rowActions` stays pinned to the right as before. Unset: the column scrolls with the others.
         */
        fixed?: 'left' | 'right'
        /**
         * optional: the cells of this column run onto more lines instead of ending in an ellipsis, whatever the table's `fitContent` says, for a column whose text is what the reader needs (a capability name on a phone). The column keeps its `minWidth` and takes its share of the width like any text column; its rows grow in height. With `sizeToContent` the column wraps and is not measured (wrap wins, as a column that wraps has no one natural width); with `fixed` it is pinned as usual; with an ellipsis column beside it that one still truncates. A pill (a tag) keeps its own single line. Not in a long list that draws only the rows on screen, whose rows stay one line high: there the column truncates as before. Unset or false: the column is as before.
         */
        wrap?: boolean
        /**
         * antd Table column minWidth in px. Mirrors antd ColumnType.minWidth. Usually the better lever under fitContent: a fixed width re-creates the overflow it was meant to fix, while a floor keeps a column readable and lets the others flex.
         */
        minWidth?: number
        /**
         * optional: size the column to its widest content, header included, in the viewer's language, instead of a fixed width that has to fit the widest language (a column of pills is wider in Italian than in English). The cells and the header of the column stay on one line, and the width is MEASURED from them once the texts are in the viewer's language: again when the language changes, when the rows or the columns change. A table that truncates (`fitContent`, or a long list) stays fixed-layout, so an ellipsis column beside it still shortens its text and shares what is left. In a long list that draws only the rows on screen, the width is measured from the header and the rows drawn so far and only grows while scrolling, so the columns do not move as rows come and go; it starts again on a new language, a new set of columns or a new set of rows (a filter, a sort, a page). A column with a `width` of its own keeps it (`width` wins); `minWidth` stays the floor. Unset or false: the column is sized as before.
         */
        sizeToContent?: boolean
        /**
         * optional, for a column of number or integer cells: `grouped` writes each value with the viewer's thousands separators in the portal's active language (88334 reads "88,334" in English and "88.334" in Italian); decimals are not changed. Only the rendering changes: the column still sorts on the numeric value and an export carries the raw number. Unset, a whole number is shown exactly as sent, as a port (8080), a year (2026) or a replica count should be. A number WITH decimals, and a `decimal` cell made of digits, always take the viewer's decimal mark (1.5 reads "1,5" in Italian), with every digit kept; `grouped` adds the thousands mark.
         */
        numberFormat?: 'grouped'
        /**
         * optional, for a column of time cells (a string cell with a time `format`: moment or date): the header carries a small button that switches the column's times between the viewer's own time zone (the default) and UTC, and says which one it shows now. It is a real button, reachable by keyboard, and does not sort the column. The full date on hover and focus follows the zone. Age and ago forms do not depend on the zone and read the same. Unset, no button and the cells are in the viewer's zone.
         */
        timeZoneToggle?: boolean
        /**
         * optional: a width in px. While the table is narrower than this (a phone), the column leaves the table and its value is written under the first text column of the row, as a small muted line `<title>: <value>`, so every fact stays in view without scrolling sideways. A row where the column holds no value writes no line. Wider, the column is drawn as ever. The export still carries it. Unset, the column is always drawn.
         */
        stackBelow?: number
        /**
         * optional: the column is not drawn, not measured and not offered anywhere on the page, and the export still carries it, under its title, in the place its position among the columns gives it. For a fact the screen folds into another column (an object column that shows a name with its kind beneath) but an export, which an auditor takes away, must keep as a column of its own. Unset, the column is drawn and exported.
         */
        exportOnly?: boolean
        /**
         * optional: the column is drawn, and the export leaves it out. For a column that folds several facts for the eye, when the export carries each of them as a column of its own (see `exportOnly`). Unset, the column is exported.
         */
        notExported?: boolean
        /**
         * optional: draw a cell of this column that holds no value (empty, the placeholders "-", "—", "n/a" and "null", an empty list, a `conditions` list with no entry) in the muted ink, and the column's header muted too when no row holds a value in it, so a column of mostly nothing recedes. Gauges, meters, spans, icons and embedded widgets are drawn from other fields and are never dimmed. Unset, every cell is drawn as it is.
         */
        dimEmpty?: boolean
        /**
         * optional, for a column of `span` cells (a waterfall): the label at the start of the bars' scale, e.g. "0". With `rulerEnd`, the header shows the two labels at the ends of the bars' track, as written (not upper-cased), instead of the title; the title stays the column's name for assistive tech. A column with a ruler has no sorter.
         */
        rulerStart?: string
        /**
         * optional, for a column of `span` cells (a waterfall): the label at the end of the bars' scale, the length that 100% stands for, e.g. "5.81 s". See `rulerStart`.
         */
        rulerEnd?: string
      }[]
      /**
       * antd Table dataSource — the table rows (renamed from `data`; `data` still accepted for back-compat)
       */
      dataSource?: {
        /**
         * the key of the column this cell belongs to
         */
        valueKey: string
        /**
         * type of cell value. `tag` renders the stringValue as a colored antd Tag (use the cell `color`). `bar` renders a reconciliation-rail Progress gauge (stringValue = percent 0-100, `color` = bar/state color, amber target-tick at 100%). `conditions` renders `stringValue` (a JSON array of {type,status,color}) as small pills, one per entry: `type` is the text, `color` is painted as sent (gray when absent) and `status` is never mapped to a colour. An entry may also carry `typeKey` (the i18n message key of the text, as `<area>.<widget>.<field>`) and `typeParams` (an object of the message's values): where the catalog has the key the pill shows that text in the viewer's language, otherwise `type` is shown, so keep writing it. Sorting uses `type`. Send green (health), red (failure), orange (transitional) or gray (unknown); cyan is for brand and interaction, never a status. `span` renders a waterfall bar, as the trace page draws a trace's spans: it starts `offsetPercent` of the way along the cell and is `widthPercent` long (both 0-100, of the column's whole scale; never thinner than 2px), in the cell `color` (else the column's, else the neutral gray), with `stringValue` (e.g. the duration, "2.10 s") written after it and `tooltip` on hover. It sorts by `offsetPercent`. Put the scale in the column title ("0 … 5.81 s"). Not `bar`, which is a progress gauge from 0 with a target mark at 100%. `meter` renders a plain thin progress bar beneath a written reading, for a quantity against its limit (CPU used of the quota): `stringValue` is the percent 0-100 the bar is filled to (clamped), `label` is the reading written above it ("7.5 of 8 cores") and the bar's accessible name, `color` is the bar's colour as a palette name (the neutral gray when absent), and `tooltip` is shown on hover and focus (the value, e.g. "94% of the limit"). It has no hatch and no target mark, so it says nothing about 100% being a goal: colour it only to flag an exception (orange past a threshold the RESTAction decides). It sorts by its percent.
         */
        kind: 'jsonSchemaType' | 'icon' | 'widget' | 'tag' | 'bar' | 'conditions' | 'span' | 'meter'
        /**
         * per-cell color — a KRATEO PALETTE name (gray, red, orange, green, blue, primary…), resolved for the light or dark mode; never a hex, which is one value in both modes. On a jsonSchemaType cell it overrides the column color, and a value that is not a palette name is applied as CSS as written. Lets each row carry its own color (e.g. status). On a jsonSchemaType string cell it colours the value as plain text, not a Tag: `success`, `warning` and `error` are the status inks of the theme (a green Ready, a red Failed), `gray` the neutral one; the colour follows the text whether it is literal, keyed (`stringValueKey`) or a time token.
         */
        color?: string
        /**
         * optional time form for a string value that is an ISO (RFC3339) time, written in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old, for an age column ("7 weeks"); `ago` how long ago, in a sentence ("52 minutes ago"); `moment` a point in time ("4 Nov, 11:10", with the year when it is another year: "10 Sep 2025, 09:30"); `date` the day alone ("4 Nov"). `relative` is the older name for `age` and `datetime` for `moment`. Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. The raw value stays in the data (and sorts as a date); only the rendering changes.
         */
        format?: 'age' | 'ago' | 'moment' | 'relative' | 'date' | 'datetime'
        /**
         * used if kind = widget
         */
        resourceRefId?: string
        /**
         * used if kind = jsonSchemaType
         */
        type?: 'string' | 'number' | 'integer' | 'decimal' | 'boolean' | 'array' | 'null'
        /**
         * value if type = string. A static word a RESTAction writes into a cell (a state, a kind of subject) is translated with `stringValueKey`, and `stringValueParams` fills a message that has a count or a name ("User {name}"). Leave both off for data: a name, a number, a percent.
         */
        stringValue?: string
        /**
         * the i18n message key for `stringValue`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `stringValue` is shown, so keep writing it.
         */
        stringValueKey?: string
        /**
         * the values for the placeholders of the message `stringValueKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `stringValueKey`; if the message needs a value that is not here, `stringValue` is shown.
         */
        stringValueParams?: {
          [k: string]: number | string
        }
        /**
         * optional: a muted, small second line under the value, on a `jsonSchemaType` string cell or a `tag` cell (e.g. the service under a span's name in a trace waterfall; the reason under a NotReady tag). A time in it is a token the browser writes in the viewer's time zone, the full date on hover: `{moment:<ISO>}` ("4 Nov, 11:10"), `{ago:<ISO>}`, `{age:<ISO>}` or `{date:<ISO>}`, around an RFC 3339 time the RESTAction sends. It wraps, or ellipsizes in a truncating table, as the value does. Omitted or empty, the cell renders exactly as without it.
         */
        secondaryText?: string
        /**
         * the i18n message key for `secondaryText`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `secondaryText` is shown, so keep writing it.
         */
        secondaryTextKey?: string
        /**
         * the values for the placeholders of the message `secondaryTextKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `secondaryTextKey`; if the message needs a value that is not here, `secondaryText` is shown.
         */
        secondaryTextParams?: {
          [k: string]: number | string
        }
        /**
         * optional: a few short, muted lines under the cell's text, on a `jsonSchemaType` string cell, one per entry, in the mono label size (the "name: value" notes under a name: tags, labels, owners). Drawn after `secondaryText` when the cell has both. On a wide table each line is one line, cut with an ellipsis, its full text its title; where a `stackBelow` column has moved under the cell (a phone) the lines come last, after the stacked values, and wrap instead of being cut. At most 5 entries are read. An entry with no text is skipped; with no entries nothing is drawn.
         */
        secondaryLines?: {
          /**
           * the line, plain text (no markup)
           */
          text: string
          /**
           * the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it.
           */
          textKey?: string
          /**
           * the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown.
           */
          textParams?: {
            [k: string]: number | string
          }
        }[]
        /**
         * optional, with `secondaryLines`: how many lines show; the rest become one more line, "+n", whose title lists the hidden texts one per line. Without it every entry shows (at most 5).
         */
        secondaryLinesMax?: number
        /**
         * optional, with `secondaryText`: the colour of that text, a KRATEO PALETTE name (gray, red, orange, green, blue, primary…), resolved for the light or dark mode; never a hex. With `secondaryVariant: tag` it is the Tag's colour. Absent: the muted gray, as before. Colour carries no meaning alone: the text says it too ("required" in red).
         */
        secondaryColor?: string
        /**
         * optional, with `secondaryText` on a `jsonSchemaType` string cell or a `tag` cell: `line` (omitted) is the muted second line under the value, in the monospace of a code-like value; `note` is that same second line in the page's own text font, for a sentence ("Billed only once the price list includes it."); `chip` writes the second text beside the value, on the same line, as a small bordered mono chip (a tenant's name with its namespace: `tenant-a`, `tenant-b +2`); `tag` writes it beside the value as a Tag, in the colour `secondaryColor` names (gray when absent), for a mark next to a name ("changed"); `inline` writes it after the value on the same line behind a middle dot, in the muted ink, for a tag and the time of its check ("OK · 14 Dec, 04:30"). The text wraps below the value only when the cell is too narrow for both, and ellipsizes in a truncating table. Omitted, the cell renders exactly as without it.
         */
        secondaryVariant?: 'line' | 'note' | 'chip' | 'tag' | 'inline'
        /**
         * value if type = number or integer
         */
        numberValue?: number
        /**
         * value if type = number or decimal
         */
        decimalValue?: string
        /**
         * value if type = boolean
         */
        booleanValue?: boolean
        /**
         * value if type = array
         */
        arrayValue?: string[]
        /**
         * used if kind = span: where the bar starts, as a percentage (0-100) of the cell's width, e.g. (span start - trace start) / trace length * 100. A value outside 0-100 is clamped.
         */
        offsetPercent?: number
        /**
         * used if kind = span: how long the bar is, as a percentage (0-100) of the cell's width, e.g. span duration / trace length * 100; cut at the cell's end, and never drawn thinner than 2px.
         */
        widthPercent?: number
        /**
         * optional link for this cell: the cell's content becomes a real link (a tab stop, Enter follows it, a middle click or the context menu opens it in a new tab, a screen reader says "link"). Like a navigate action it takes an in-app route (one leading `/`, e.g. `/observability/component/snowplow`) or an http(s) URL, which opens in a new tab; any other value (`javascript:`, `data:`, `//host`) is not a link and the cell is drawn as plain content. Omitted or empty, the cell renders exactly as without it.
         */
        href?: string
        /**
         * optional antd Tooltip text for this cell, shown on hover and on keyboard focus, for every cell kind (e.g. a span's OTel StatusMessage on its error tag). When set, it replaces the cell's own full-text-on-hover title, so a cell never shows two tooltips. Omitted or empty, the cell renders exactly as without it.
         */
        tooltip?: string
        /**
         * the i18n message key for `tooltip`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tooltip` is shown, so keep writing it.
         */
        tooltipKey?: string
        /**
         * the values for the placeholders of the message `tooltipKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tooltipKey`; if the message needs a value that is not here, `tooltip` is shown.
         */
        tooltipParams?: {
          [k: string]: number | string
        }
        /**
         * optional, any cell kind: the cell's content starts this many levels in (16px each), e.g. a span's depth under the span that called it in a trace waterfall. Omitted or 0, the cell is laid out exactly as without it.
         */
        indent?: number
        /**
         * used if kind = meter: the written reading shown above the bar ("13 of 16 GiB"), and the accessible name the bar announces with its percent. Omitted, the bar has no written reading and is named by its column's title.
         */
        label?: string
        /**
         * the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it.
         */
        labelKey?: string
        /**
         * the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown.
         */
        labelParams?: {
          [k: string]: number | string
        }
      }[][]
      /**
       * antd Table pagination config (subproperties mirror antd).
       */
      pagination?: {
        /**
         * number of rows per page
         */
        pageSize?: number
        /**
         * default page size
         */
        defaultPageSize?: number
        /**
         * server-side pagination: the TOTAL row count across all pages (the widget's `dataSource` holds only the current page/window). Set by the widgetDataTemplate from the full list length so the pager renders the correct number of pages. When present, the Table uses controlled server-side pagination (each page fetched on demand) instead of client-side slicing of dataSource.
         */
        total?: number
        /**
         * server-side pagination: the 1-based current page (controlled). Usually driven by the request `page` param, not the CR.
         */
        current?: number
        /**
         * hide the pager when there is a single page
         */
        hideOnSinglePage?: boolean
        /**
         * use the simple pager
         */
        simple?: boolean
        /**
         * pager position(s)
         */
        position?: ('topLeft' | 'topCenter' | 'topRight' | 'bottomLeft' | 'bottomCenter' | 'bottomRight')[]
      }
      /**
       * antd Table bordered
       */
      bordered?: boolean
      /**
       * Fit columns to the container instead of horizontal-scrolling: a wide cell ellipsis-truncates (full text on hover) rather than pushing a scrollbar. Ignored for virtualized (very large) tables.
       */
      fitContent?: boolean
      /**
       * true: the table is not drawn at all, with no frame and no gap. Computed by the page from the data the table itself reads (`widgetDataTemplate`), so a page can list the table and have it say that it has nothing to show, when another part of the page already says why. Without it a table with no rows shows `emptyText`. Unset or false: drawn as before
       */
      hidden?: boolean
      /**
       * Whether the reader can resize the columns by dragging the right edge of a header (or with the arrow keys on its handle). On when omitted; set false to keep the columns at the widths the table lays out. Widths a reader set are remembered per viewer in the browser, and ignored while this is false.
       */
      resizableColumns?: boolean
      /**
       * the sentence the table shows when it has no rows: why it is empty and what to do next, e.g. "Nothing here yet. Items appear once one is added.". Plain text. When omitted the table says "No rows".
       */
      emptyText?: string
      /**
       * the i18n message key for `emptyText`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `emptyText` is shown, so keep writing it.
       */
      emptyTextKey?: string
      /**
       * the values for the placeholders of the message `emptyTextKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `emptyTextKey`; if the message needs a value that is not here, `emptyText` is shown.
       */
      emptyTextParams?: {
        [k: string]: number | string
      }
      /**
       * Why this table cannot be exported now, one plain sentence, e.g. "The records were not read.". While it is not empty the download control is drawn greyed out, shows this sentence on hover and focus, and offers no format. Empty or omitted, the export is offered. It does not make a table appear: a table that is not drawn has no control.
       */
      exportDisabledReason?: string
      /**
       * the i18n message key for `exportDisabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `exportDisabledReason` is shown, so keep writing it.
       */
      exportDisabledReasonKey?: string
      /**
       * the values for the placeholders of the message `exportDisabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `exportDisabledReasonKey`; if the message needs a value that is not here, `exportDisabledReason` is shown.
       */
      exportDisabledReasonParams?: {
        [k: string]: number | string
      }
      /**
       * What the exported file will be missing, one plain sentence, e.g. "The file holds the latest 200 records.". While it is not empty the export is still offered, and the page asks, with this sentence, before it saves the file. Empty or omitted, nothing is asked on its account. The sentence is not written into the file.
       */
      exportIncompleteReason?: string
      /**
       * the i18n message key for `exportIncompleteReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `exportIncompleteReason` is shown, so keep writing it.
       */
      exportIncompleteReasonKey?: string
      /**
       * the values for the placeholders of the message `exportIncompleteReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `exportIncompleteReasonKey`; if the message needs a value that is not here, `exportIncompleteReason` is shown.
       */
      exportIncompleteReasonParams?: {
        [k: string]: number | string
      }
      /**
       * Whether the table offers its download (Export) control. On when omitted; set false to hide the control. Use false on a table that shows personal data, so the page offers no one-click copy of it.
       */
      exportable?: boolean
      /**
       * antd Table size. Defaults to 'middle' when omitted (matching Button), so an unset value has a documented, Brand-consistent density rather than antd's raw default
       */
      size?: 'large' | 'middle' | 'small'
      /**
       * it's the filters prefix to get right values
       */
      prefix?: string
      /**
       * optional route path to navigate to on row click; `{valueKey}` placeholders are filled from that row's cells (e.g. /compositions/{ns}/{name})
       */
      rowNavigateTo?: string
      /**
       * optional: the id of an action in `actions` that a click on a row fires, with that row's values as its payload (a drawer that opens the record, a modal), and so does Enter or Space on the focused row. The row is then a keyboard-reachable control (role button, a tab stop). The `rowActions` cell keeps its own clicks and keys and never reaches the row. With `rowNavigateTo` also set, this wins. An id that `actions` does not define is reported when the row is clicked. Unset, a row does what it did.
       */
      rowClickActionId?: string
      /**
       * per-row action controls, rendered in a trailing column of each row as a kebab (⋯) menu or as buttons (see rowActionsDisplay) — the same field List takes as itemTemplate.rowActions. Each entry references an action id from widgetData.actions and is fired with the row's values as the action payload (customPayload): an object of each cell's valueKey to its value, so a navigate path of /x/${name} goes to that row's `name` cell. A click or key on a control never fires the row's rowNavigateTo, which keeps working everywhere else on the row.
       */
      rowActions?: {
        /**
         * id of an action defined in widgetData.actions to fire when this menu item is clicked
         */
        actionId: string
        /**
         * menu item label
         */
        label: string
        /**
         * the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown.
         */
        labelParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it.
         */
        labelKey?: string
        /**
         * optional Font Awesome icon name for the menu item
         */
        icon?: string
        /**
         * render the menu item in a destructive (red) style
         */
        danger?: boolean
        /**
         * the button's emphasis where row actions show as buttons (a List card footer, or rowActionsDisplay: buttons). Unset: the first action is primary and the rest default. Set default on the first to have no primary. Ignored in the kebab menu.
         */
        type?: 'primary' | 'default'
        /**
         * optional: the valueKey of a cell that decides, row by row, whether this action is shown. The action is drawn on a row whose cell at this key has `stringValue` "true"; on every other row it is absent (not disabled): a cell that is missing, one with no stringValue, or any other value hides it, so a RESTAction that forgets the cell never offers an action it did not mean to. A row with no visible action has an empty trailing cell (no kebab, no buttons). The cell needs no column. Unset, the action is shown on every row, exactly as without it.
         */
        visibleWhenKey?: string
        /**
         * optional: the key of a field of the row that decides, row by row, whether this action is drawn disabled: on a row where that field is the string "true" the control stays visible but cannot be used, and shows `disabledReason` (on hover and focus for buttons, under the label in the menu). Any other value, or a missing field, leaves it enabled, and the server still decides. Build the field from an access review so a person who may not act sees why. Unset, the action is never disabled.
         */
        disabledWhenKey?: string
        /**
         * why the action is disabled on a row where `disabledWhenKey` is "true", one plain sentence ("You need edit access to scale this"). Read as the control's description. Without it the control is disabled with no reason, so always set it.
         */
        disabledReason?: string
        /**
         * the i18n message key for `disabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `disabledReason` is shown, so keep writing it.
         */
        disabledReasonKey?: string
        /**
         * the values for the placeholders of the message `disabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `disabledReasonKey`; if the message needs a value that is not here, `disabledReason` is shown.
         */
        disabledReasonParams?: {
          [k: string]: number | string
        }
        /**
         * optional: the name of a field of the row that holds a catalog message KEY for that row's reason (e.g. `notReadyReasonKey`), so each row says its own why in the viewer's language. On a row where the field is a non-empty string the action is drawn disabled and shows that message, filled with the values of `disabledReasonParamsField`, in place of `disabledReason`; `disabledReason` is still the text shown where the catalog has no entry for the key. An empty or missing field leaves the action enabled (or disabled by `disabledWhenKey`, with `disabledReason`). Unset, every row uses `disabledReason`.
         */
        disabledReasonKeyField?: string
        /**
         * optional, with `disabledReasonKeyField`: the name of a field of the row holding the ICU values of that message, as an object or as the JSON text of one (a Table cell's `stringValue`), e.g. `{"crd": "redis"}`. Unset, the message is filled with no values.
         */
        disabledReasonParamsField?: string
        /**
         * optional: draw this action as a visible text link beside the row's kebab instead of inside it, so the one verb people come to the row for ("Manage access") is one click away and the rest stay in the menu. Read in the default `menu` display, where when every action of the row is inline the kebab is not drawn; in the `buttons` display (every verb already a button) an inline action is drawn as the link and the others stay buttons, so a row can carry a quiet "Open" beside an outlined "Rename". A disabled inline action shows its `disabledReason` like a button does. Unset, the action is a menu item, as before.
         */
        inline?: boolean
        /**
         * optional: `agentiko` draws this action as the entry point to the Agentiko agent, exactly as the Agentiko Button widget does: the gradient fill and mark (outlined with `type: default`); with the agent not licensed, outlined with a lock and a reason a keyboard reaches, still live (its action opens the rail on the licence panel); with the agent unreachable, disabled with that reason. Point `actionId` at a navigate action whose path is the `?ask=` prompt. In the kebab the item keeps the mark or the lock beside its label and its reason under it. Unset, an ordinary action.
         */
        intent?: 'agentiko'
      }[]
      /**
       * how rowActions are presented: menu (a kebab (⋯) in the row's last cell, default) | buttons (antd Buttons in the row's last cell, in declared order: the first primary, the rest default, a danger entry as danger). The whole-row click (rowNavigateTo) is unchanged either way. Same field and values as List's itemTemplate.rowActionsDisplay.
       */
      rowActionsDisplay?: 'menu' | 'buttons'
      /**
       * the actions of the widget (canonical map; see src/schemas/actions.schema.json). Referenced per-row by rowActions.
       */
      actions?: {
        /**
         * rest api call actions triggered by the widget
         */
        rest?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * the identifier of the k8s custom resource that should be represented
           */
          resourceRefId?: string
          /**
           * builds the object this action writes to from the row it was fired on, so ONE row action serves a list of mixed kinds (Pause on every row of the Compositions list). Each value is text with `${field}` placeholders of the row (a Table or Listy row action; the fields are the row's own values). Without a `resourceRefId` the target is the whole destination: give it a `verb` and the action's own `payload` (no ref is declared, so there is nothing for snowplow to filter on a placeholder). With one, the ref's verb and payload are used and only its path is replaced by the target. A row on which any placeholder has no plain value gets NO action (it is not drawn), and if one is fired anyway nothing is sent and the person is told: a write never goes to a half-built target. Confirmations (including typeToConfirm), `disabledWhenKey` and `disabledReason` work unchanged, and the write is made with the caller's own permissions.
           */
          target?: {
            /**
             * the write's verb when the action names no `resourceRefId`. With a `resourceRefId` it is ignored: the ref's verb is used.
             */
            verb?: 'POST' | 'PUT' | 'PATCH' | 'DELETE'
            /**
             * the object's apiVersion, e.g. `${apiVersion}` (`group/version`, or `v1` for the core group)
             */
            apiVersion: string
            /**
             * the object's plural resource name, e.g. `${resource}`
             */
            resource: string
            /**
             * the object's name, e.g. `${name}`
             */
            name: string
            /**
             * the object's namespace, e.g. `${namespace}`. Leave it out for a cluster-scoped object.
             */
            namespace?: string
            /**
             * optional: a SUBRESOURCE of the object, e.g. `status`, so a write that must go to the subresource (approving or revoking an object by a PATCH on its `status`) reaches it. Passed to snowplow's `/call` as the `subresource` query parameter, which bypasses the cache for it. One path segment: lowercase letters, digits and `-`, starting and ending with a letter or digit (no `/`, `?`, `#` or `%`); anything else makes the target unbuildable and nothing is sent. A step-up policy that gates the write must name it `<resource>/<subresource>` (e.g. `grants/status`); one that names only `<resource>` does not cover it. Unset: no subresource, the write goes to the object as it always did.
             */
            subresource?: string
          }
          /**
           * whether user confirmation is required before triggering the action
           */
          requireConfirmation?: boolean
          /**
           * the words of the confirmation this action opens before it runs, written for the person deciding. It does not add a dialog: it changes the words of the one write confirmation that opens anyway (every POST, PUT, PATCH and DELETE, and a read-only action with requireConfirmation). When set, that dialog shows this title, message, optional alert and OK label, and folds its own technical facts (verb, resource, cluster, namespace and the YAML it will send) under a collapsed "What will be sent" disclosure. Without it, the dialog shows those facts as its body. Like any widgetData field it can be filled from widgetDataTemplate (forPath: actions.rest[0].confirmation).
           */
          confirmation?: {
            /**
             * the dialog title: a question naming what will happen, e.g. "Uninstall my-blueprint?"
             */
            title: string
            /**
             * the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown.
             */
            titleParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it.
             */
            titleKey?: string
            /**
             * one or two sentences under the title saying what the action does, e.g. "This removes the blueprint my-blueprint from the Platform."
             */
            message: string
            /**
             * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
             */
            messageParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
             */
            messageKey?: string
            /**
             * an antd Alert under the message, for what the person should know before confirming (e.g. the compositions created from a blueprint). Leave it out when there is nothing to say.
             */
            alert?: {
              /**
               * the Alert's type: warning (amber), info or error
               */
              type: 'warning' | 'info' | 'error'
              /**
               * the Alert's text, e.g. "1 composition was created from it."
               */
              message: string
              /**
               * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
               */
              messageParams?: {
                [k: string]: number | string
              }
              /**
               * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
               */
              messageKey?: string
              /**
               * the name of a field of the row this action fires from (a Table or List row action) whose value is a list: the Alert then names those objects, one line each, taken from the row that was clicked. Each entry is a name, or an object with `label` and optionally `href`, `tag`, and `tagKey` with `tagParams` for a tag in the viewer's language (the same as `items`). A long list shows its first entries and counts the rest. Used for a confirmation written once for every row, e.g. "Removing this registry affects" the blueprints that use it. The list is the row's whole list, so "and N more" counts from all of it, not from what a page has loaded; the row must carry it whole. The dialog cannot tell "nothing is affected" from "the list could not be read": without a list in the row it shows no lines. A page that may fail to read the list must say so itself, e.g. in the Alert's `message` computed from the same read. With `items` also set, `items` is what the Alert shows.
               */
              itemsFrom?: string
              /**
               * the objects the Alert is about, one line each under its text
               */
              items?: {
                /**
                 * the object's name
                 */
                label: string
                /**
                 * where the label links to; it opens in a new tab, so the confirmation stays open
                 */
                href?: string
                /**
                 * a short neutral tag after the label, e.g. the object's own state word (Ready, Paused)
                 */
                tag?: string
                /**
                 * the values for the placeholders of the message `tagKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tagKey`; if the message needs a value that is not here, `tag` is shown.
                 */
                tagParams?: {
                  [k: string]: number | string
                }
                /**
                 * the i18n message key for `tag`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tag` is shown, so keep writing it.
                 */
                tagKey?: string
                /**
                 * the colour of this item's tag, beside the tag's own word: `success`, `warning`, `error` or `default` (no colour). Any other value reads as `default`. It only colours the tag, so give the tag a word too
                 */
                tone?: 'success' | 'warning' | 'error' | 'default'
              }[]
            }
            /**
             * the form values this confirmation lists as old to new, one line each, so the person sees what a Save changes. Each entry names a field of the submitting Form and the words the person knows it by. The Form fills `from` (what the form opened with) and `to` (what is being saved) when it submits, and the dialog lists only the entries whose value changed. An action no Form submits has no form values, so lists nothing.
             */
            changes?: {
              /**
               * the Form field's name: the key the Form collects the value under
               */
              name: string
              /**
               * what the person calls the field, e.g. "Primary colour"
               */
              label: string
              /**
               * the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown.
               */
              labelParams?: {
                [k: string]: number | string
              }
              /**
               * the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it.
               */
              labelKey?: string
              /**
               * filled in by the Form, not authored: the value the form opened with; empty when the field had none
               */
              from?: string
              /**
               * filled in by the Form, not authored: the value being saved; empty when the field is now empty
               */
              to?: string
            }[]
            /**
             * at most eight answers of the submitting Form that this confirmation says in its own words, so a title or message can name what the person has just chosen ("Share with maria.verdi?"). Each entry fills one placeholder of the message that `titleKey` or `messageKey` names: the Form reads the answer as the person submits and hands it over as that placeholder's value; the sentence itself stays the catalog's. A name also written by hand in `titleParams` or `messageParams` is refused. A secret field is never read: the mask stands in its place. If an entry cannot be filled (the field is not in the Form, or it is a group, an object or a list of objects) nothing is filled and the dialog shows the literal `title` and `message`, which the chart always writes beside the keys. Read by the Form only.
             */
            fields?: {
              /**
               * the placeholder name in the message, e.g. `who` for `{who}`
               */
              param: string
              /**
               * the Form field whose answer fills it: the field's whole name as one key, else its path (`group.name`); a leaf, never a group
               */
              field: string
              /**
               * for a choice: `value` asks for the stored value (the const); absent, the option's title in the viewer's language
               */
              as?: 'value'
              /**
               * for a list: how many are named before `moreKey` says how many more (default 3)
               */
              maxItems?: number
              /**
               * for text: where it is cut with an ellipsis (default 80)
               */
              maxLength?: number
              /**
               * the catalog key of the message that names a list's rest, with `{head}` (also `{shown}`) and `{count}`; default `app.common.action-confirmation.list-more`
               */
              moreKey?: string
              /**
               * the catalog key of the word for an optional field left empty; default `app.common.action-confirmation.no-value` ("none")
               */
              emptyKey?: string
            }[]
            /**
             * asks the person to type a name before the OK button is enabled, so a destructive action cannot be confirmed by habit. The dialog shows an input labelled with the name to type; OK stays disabled until the typed text equals `value` exactly (surrounding spaces are ignored, capitals count). The dialog's own words come from the catalog, not from here. `value` may contain `${field}` placeholders, filled at click time from the row the action was fired on (Table and Listy rowActions) or from the submitting Form's values, so one action serves every row; a field that holds a list is said the way a person would ("a, b and c", "a, b, c and 4 more", "none"), never as JSON; the same `${field}` placeholders work in this confirmation's title, message, alert and OK label, and in the values of its `...Params`. If a placeholder in `value` cannot be filled, the action does not run and the person is told so: the gate is never dropped.
             */
            typeToConfirm?: {
              /**
               * the exact text the person must type, e.g. the object's name, or `${name}` to take it from the clicked row
               */
              value: string
              /**
               * optional: ask for the name only when a value of the row, or of the submitting Form, is one of these, e.g. `{"field": "replicas", "values": ["0"]}` for a form that also stops something. With any other value the dialog is the plain confirmation. If the field has no plain value the name is asked: the gate is only left out when the value is known.
               */
              when?: {
                /**
                 * the name of the field to look at
                 */
                field: string
                /**
                 * the values, as text, for which the name is asked
                 *
                 * @minItems 1
                 */
                values: [string, ...string[]]
              }
            }
            /**
             * the OK button's label: the verb the action performs, e.g. "Uninstall". The button is danger-styled when the write deletes, as without a confirmation
             */
            okLabel: string
            /**
             * the values for the placeholders of the message `okLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okLabelKey`; if the message needs a value that is not here, `okLabel` is shown.
             */
            okLabelParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `okLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okLabel` is shown, so keep writing it.
             */
            okLabelKey?: string
            /**
             * a line of text below the alert (below the message when there is no alert), e.g. what holds for what the alert does not list. Absent or empty: no line. It may carry `${field}` placeholders like the other words of the confirmation
             */
            note?: string
            /**
             * the values for the placeholders of the message `noteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noteKey`; if the message needs a value that is not here, `note` is shown.
             */
            noteParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `note`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `note` is shown, so keep writing it.
             */
            noteKey?: string
            /**
             * why the OK button cannot be used now. With text here the OK button stays locked, and says this text as its tooltip and to a screen reader; the same sentence is also drawn in the dialog, unless it already stands there (as the message, the alert's text or the note). Absent or empty: OK is usable. A locked OK without a reason cannot exist
             */
            okDisabledReason?: string
            /**
             * the values for the placeholders of the message `okDisabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okDisabledReasonKey`; if the message needs a value that is not here, `okDisabledReason` is shown.
             */
            okDisabledReasonParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `okDisabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okDisabledReason` is shown, so keep writing it.
             */
            okDisabledReasonKey?: string
          }
          /**
           * a message that will be displayed inside a toast in case of error
           */
          errorMessage?: string
          /**
           * the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown.
           */
          errorMessageParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it.
           */
          errorMessageKey?: string
          /**
           * what the person can do about a refused write, shown under "Details" of the refusal toast ahead of the status and the server's own text, e.g. which permission is missing or whom to ask. The toast's one sentence stays the action's `errorMessage` (or the standard one); this is the longer help behind it. Omit it for no change.
           */
          errorDetails?: string
          /**
           * the values for the placeholders of the message `errorDetailsKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorDetailsKey`; if the message needs a value that is not here, `errorDetails` is shown.
           */
          errorDetailsParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `errorDetails`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorDetails` is shown, so keep writing it.
           */
          errorDetailsKey?: string
          /**
           * what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change.
           */
          errorMessageCases?: {
            /**
             * the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status.
             */
            status?: string
            /**
             * a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone.
             */
            when?: string
            /**
             * the i18n message key of the sentence to show, as `<area>.<widget>.<field>`.
             */
            key: string
            /**
             * the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives.
             */
            params?: {
              [k: string]: number | string
            }
            /**
             * the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`.
             */
            fallback?: string
          }[]
          /**
           * name of an ARRAY field in the submitted values: the action fans out into ONE ordered write per element (for each write, that field is replaced by the single element before payload/payloadToOverride interpolation). The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics); onEventNavigateTo is not supported on a fan-out action
           */
          fanOutPath?: string
          /**
           * ordered list of DISTINCT writes applied as ONE gated set (e.g. one Form submit creating a Role AND its RoleBinding): each op resolves its OWN resourceRefId (verb + path + payload base) and builds its OWN payload/payloadToOverride against the SAME submitted values. The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics). Mutually exclusive with fanOutPath; onEventNavigateTo is not supported on a multi-op action. The action's own top-level payload/payloadToOverride are IGNORED when ops is present and its top-level resourceRefId is ignored for dispatch (it must still name a valid resource ref — point it at the first op's)
           */
          ops?: {
            /**
             * the identifier of the resource ref this op targets: its verb (must be mutating), path and payload base. Exactly one of `resourceRefId` and `await` is given
             */
            resourceRefId?: string
            /**
             * an entry that writes nothing and WAITS: the set goes on to the next entry only when what this entry reads satisfies `until`. Give it instead of `resourceRefId` (exactly one of the two). It reads with the signed-in person's own token through `/call?`, like `readFirst`: once when it starts, again whenever the platform's live-refresh stream says what it reads has changed, and once after that stream reconnects. It NEVER reads on a timer and has no time limit: it ends when `until` holds, when the person stops it, or when a read fails. While it waits the window says `message`, lists `entries` and offers only the stop button: closing the window, Esc and a click outside do nothing. A stop ends the whole set: nothing after this entry is sent, and what was sent before it is not undone. A read that does not answer 2xx, or an answer that is not JSON, ends the wait with a sentence and sends nothing after it. `.json` is the submitted values, or the action's own `payload` for an action with no form. A wait over a LIST gives `expected`, `seen` and `listed` instead of (or with) `until`: it is over only when every expected id was seen in the list as it was when the person confirmed and is missing from a later complete read. An id that was never seen is never gone (the window says it cannot follow and stays open), and an error, a refused or an unreadable list never counts as gone: it ends the wait as a failed read.
             */
            await?: {
              /**
               * for a wait over a list: a `${…}` jq expression over `.json` and `.before` that gives an array of ids (strings), the entries the set means to see go. `.before` is what the set read right before its first write, the list as it was when the person confirmed.
               */
              expected?: string
              /**
               * for a wait over a list: a `${…}` jq expression over `.json` and `.read` (one complete read) that gives an array of ids (strings), the entries that list holds now. Give anything but an array when the read is not complete (more pages left, a stage that failed): that is an unreadable list and ends the wait as a failed read. Give a uid where the read has one, else `namespace/name`: an entry that disappears and comes back with a new uid is a new one.
               */
              listed?: string
              /**
               * the path of the GET: text, or a `${…}` jq expression over `.json` that gives it. It must begin with `/call?`, the one way the portal reads. Anything else is refused as a wrong set-up and nothing is sent.
               */
              path: string
              /**
               * for a wait over a list: a `${…}` jq expression over `.json` and `.before` that gives an array of ids (strings), the entries that list held when the person confirmed. Only an expected id that is in it can count as gone.
               */
              seen?: string
              /**
               * a `${…}` jq expression over `.json`, `.read` (this entry's answer) and, for a wait over a list, `.gone` and `.left` (the expected ids that are gone, and those that are not yet). The wait ends only when it gives exactly `true`; anything else, including an expression that does not evaluate, keeps waiting.
               */
              until?: string
              /**
               * the sentence at the top of the waiting window, e.g. how many of the things being waited for are done. Like `successMessage` it may be a `${…}` jq expression. `messageKey` names the catalog message for it.
               */
              message?: string
              /**
               * the sentence of the window when a complete read of a wait over a list holds an entry that was not in the list the person confirmed (a new one, or one that came back under a new id): nothing more is sent. Like `message` it may be a `${…}` jq expression; `newMessageKey` names its catalog message. Without it the platform says so in its own words.
               */
              newMessage?: string
              /**
               * the i18n message key for `newMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `newMessage` is shown, so keep writing it.
               */
              newMessageKey?: string
              /**
               * the values for the placeholders of the message `newMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `newMessageKey`; if the message needs a value that is not here, `newMessage` is shown.
               */
              newMessageParams?: {
                [k: string]: number | string
              }
              /**
               * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
               */
              messageKey?: string
              /**
               * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
               */
              messageParams?: {
                [k: string]: number | string
              }
              /**
               * the title of the waiting window while it waits. Like `successMessage` it may be a `${…}` jq expression. `titleKey` names the catalog message for it.
               */
              title?: string
              /**
               * the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it.
               */
              titleKey?: string
              /**
               * the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown.
               */
              titleParams?: {
                [k: string]: number | string
              }
              /**
               * the title of the window after a stop. `stoppedTitleKey` names the catalog message for it.
               */
              stoppedTitle?: string
              /**
               * the i18n message key for `stoppedTitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `stoppedTitle` is shown, so keep writing it.
               */
              stoppedTitleKey?: string
              /**
               * the values for the placeholders of the message `stoppedTitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `stoppedTitleKey`; if the message needs a value that is not here, `stoppedTitle` is shown.
               */
              stoppedTitleParams?: {
                [k: string]: number | string
              }
              /**
               * the title of the window when a write AFTER this entry is refused: the window then says that write's own `errorMessage` and lists `entries` as they were last read. `refusedTitleKey` names the catalog message for it.
               */
              refusedTitle?: string
              /**
               * the i18n message key for `refusedTitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `refusedTitle` is shown, so keep writing it.
               */
              refusedTitleKey?: string
              /**
               * the values for the placeholders of the message `refusedTitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `refusedTitleKey`; if the message needs a value that is not here, `refusedTitle` is shown.
               */
              refusedTitleParams?: {
                [k: string]: number | string
              }
              /**
               * the words beside an entry whose `state` is `other` (listed, but not one of the things being waited for). `otherLabelKey` names the catalog message for it.
               */
              otherLabel?: string
              /**
               * the i18n message key for `otherLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `otherLabel` is shown, so keep writing it.
               */
              otherLabelKey?: string
              /**
               * the values for the placeholders of the message `otherLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `otherLabelKey`; if the message needs a value that is not here, `otherLabel` is shown.
               */
              otherLabelParams?: {
                [k: string]: number | string
              }
              /**
               * the text of the progress bar the window shows when `entries` lists at least one: how far the wait is, e.g. "2 of 3 deleted". The bar counts the entries whose `state` is `done` against all of them; this text is its label (and the label a screen reader reads). Like `successMessage` it may be a `${…}` jq expression over `.json` and `.read`, worked out at each read. `progressKey` names the catalog message for it.
               */
              progress?: string
              /**
               * the i18n message key for `progress`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `progress` is shown, so keep writing it.
               */
              progressKey?: string
              /**
               * the values for the placeholders of the message `progressKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `progressKey`; if the message needs a value that is not here, `progress` is shown.
               */
              progressParams?: {
                [k: string]: number | string
              }
              /**
               * a line of text under the list while the window waits, e.g. what happens once the wait is over. Like `successMessage` it may be a `${…}` jq expression over `.json` and `.read`, worked out at each read. `noteKey` names the catalog message for it.
               */
              note?: string
              /**
               * the i18n message key for `note`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `note` is shown, so keep writing it.
               */
              noteKey?: string
              /**
               * the values for the placeholders of the message `noteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noteKey`; if the message needs a value that is not here, `note` is shown.
               */
              noteParams?: {
                [k: string]: number | string
              }
              /**
               * a line of text under the list after a stop, e.g. what is still going on; with a count in its parameters a catalog message can be an ICU plural. Like `successMessage` it may be a `${…}` jq expression over `.json` and `.read` (the last answer). `stoppedNoteKey` names the catalog message for it.
               */
              stoppedNote?: string
              /**
               * the i18n message key for `stoppedNote`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `stoppedNote` is shown, so keep writing it.
               */
              stoppedNoteKey?: string
              /**
               * the values for the placeholders of the message `stoppedNoteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `stoppedNoteKey`; if the message needs a value that is not here, `stoppedNote` is shown.
               */
              stoppedNoteParams?: {
                [k: string]: number | string
              }
              /**
               * a `${…}` jq expression over `.json`, `.read` and, for a wait over a list, `.gone`, `.left` and `.fresh` (the ids of a complete read that were not in the confirmed list) giving the list the window shows, in order: `[{name, namespace, state, since}]`, `namespace` (optional) shown after the name so two entries with the same name stay apart, `state` being `done`, `waiting` or `other`, `since` an ISO time (optional) that `waitingLabel` shows. A list that cannot be worked out is not shown.
               */
              entries?: string
              /**
               * the words beside an entry whose `state` is `done`. `doneLabelKey` names the catalog message for it.
               */
              doneLabel?: string
              /**
               * the i18n message key for `doneLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `doneLabel` is shown, so keep writing it.
               */
              doneLabelKey?: string
              /**
               * the values for the placeholders of the message `doneLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `doneLabelKey`; if the message needs a value that is not here, `doneLabel` is shown.
               */
              doneLabelParams?: {
                [k: string]: number | string
              }
              /**
               * the words beside an entry whose `state` is `waiting`; `{since}` in the catalog message is that entry's `since`, written by the browser in the viewer's zone. `waitingLabelKey` names the catalog message for it.
               */
              waitingLabel?: string
              /**
               * the i18n message key for `waitingLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `waitingLabel` is shown, so keep writing it.
               */
              waitingLabelKey?: string
              /**
               * the values for the placeholders of the message `waitingLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `waitingLabelKey`; if the message needs a value that is not here, `waitingLabel` is shown.
               */
              waitingLabelParams?: {
                [k: string]: number | string
              }
              /**
               * what the person is told about leaving the page while it waits: nothing goes on by itself once the page is closed or reloaded. `keepOpenMessageKey` names the catalog message for it.
               */
              keepOpenMessage?: string
              /**
               * the i18n message key for `keepOpenMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `keepOpenMessage` is shown, so keep writing it.
               */
              keepOpenMessageKey?: string
              /**
               * the values for the placeholders of the message `keepOpenMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `keepOpenMessageKey`; if the message needs a value that is not here, `keepOpenMessage` is shown.
               */
              keepOpenMessageParams?: {
                [k: string]: number | string
              }
              /**
               * the label of the stop button, which has the focus while the window waits. `stopLabelKey` names the catalog message for it.
               */
              stopLabel?: string
              /**
               * the i18n message key for `stopLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `stopLabel` is shown, so keep writing it.
               */
              stopLabelKey?: string
              /**
               * the values for the placeholders of the message `stopLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `stopLabelKey`; if the message needs a value that is not here, `stopLabel` is shown.
               */
              stopLabelParams?: {
                [k: string]: number | string
              }
              /**
               * the sentence the window says after a stop: what is still going on and that what was done is not undone. May be a `${…}` jq expression over `.json` and `.read` (the last answer). `stoppedMessageKey` names the catalog message for it.
               */
              stoppedMessage?: string
              /**
               * the i18n message key for `stoppedMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `stoppedMessage` is shown, so keep writing it.
               */
              stoppedMessageKey?: string
              /**
               * the values for the placeholders of the message `stoppedMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `stoppedMessageKey`; if the message needs a value that is not here, `stoppedMessage` is shown.
               */
              stoppedMessageParams?: {
                [k: string]: number | string
              }
            }
            /**
             * name of an ARRAY field in the submitted values: this op expands into ONE write per element, in the array's order (for each write that field is replaced by the single element before payload/payloadToOverride interpolation), e.g. one DELETE per access grant beside the DELETE of the user. An array with nothing in it adds no write. Absent: the op is one write. Not the action's own top-level fanOutPath, which stays exclusive with ops
             */
            fanOutPath?: string
            /**
             * HTTP statuses that count as applied for this op: the set goes on to its next op and the outcome reports it as applied. For a create, `["409"]` is an object that is already there; for a delete, `["404"]` is one that is already gone. Only 4xx statuses other than 401, 403, 408 and 429 are accepted (a refused sign-in, a missing right, a timeout or a rate limit is never `already as wanted`). A `409` counts as applied only when the answer says the object already exists (reason AlreadyExists) and is not still being deleted; a conflict on an update, an object still being deleted, or an answer that cannot be read fails the op. Absent: any failure stops the set
             */
            okStatuses?: string[]
            /**
             * a `${...}` jq expression over the submitted values (`.json`): the entry joins the set only when it evaluates to true, so one submit can choose between sets of writes (for example one pair of writes when a scope field says `namespace` and another when it says `some`). Decided before anything is sent; an expression that cannot be evaluated sends nothing. Absent: the entry always joins
             */
            when?: string
            /**
             * static payload sent with this op's request
             */
            payload?: {
              [k: string]: unknown
            }
            /**
             * list of this op's payload fields to override dynamically (values interpolate against the same submitted values as every other op)
             */
            payloadToOverride?: {
              /**
               * name of the field to override
               */
              name: string
              /**
               * value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. `{unix}` is that same moment as whole unix seconds (`1766400005`), for a name the click makes unique: every `{now}` and `{unix}` of one send is the same instant. It needs no form.
               */
              value: string
            }[]
            /**
             * a message that will be displayed inside a toast when this op fails, in place of the set's own sentence (which counts what was applied). The first failing op's message is shown and the ops after it are not sent; the toast still says whether anything was applied before it. Say what already succeeded in the message when it matters (what the person has to do next).
             */
            errorMessage?: string
            /**
             * the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it.
             */
            errorMessageKey?: string
            /**
             * what the person can do about it when THIS op is the one that fails, shown under "Details" of the toast ahead of the status and the server's own text. The toast's one sentence stays this op's `errorMessage`. Plain text. Omit it for no change.
             */
            errorDetails?: string
            /**
             * the values for the placeholders of the message `errorDetailsKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorDetailsKey`; if the message needs a value that is not here, `errorDetails` is shown.
             */
            errorDetailsParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `errorDetails`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorDetails` is shown, so keep writing it.
             */
            errorDetailsKey?: string
            /**
             * the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown.
             */
            errorMessageParams?: {
              [k: string]: number | string
            }
            /**
             * what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change. On an op of an `ops` set: said when THIS op is the one that fails (the first failing op's message is shown; the ops after it are not sent).
             */
            errorMessageCases?: {
              /**
               * the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status.
               */
              status?: string
              /**
               * a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone.
               */
              when?: string
              /**
               * the i18n message key of the sentence to show, as `<area>.<widget>.<field>`.
               */
              key: string
              /**
               * the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives.
               */
              params?: {
                [k: string]: number | string
              }
              /**
               * the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`.
               */
              fallback?: string
            }[]
            /**
             * the same as the action's `onErrorSetExtras`, for THIS op when it is the one that fails: key -> a `${…}` jq expression over the error body as `.response` (and the submitted values as `.json`), or plain text. A transport failure with no answer sets nothing.
             */
            onErrorSetExtras?: {
              [k: string]: string
            }
          }[]
          /**
           * a message that will be displayed inside a toast in case of success
           */
          successMessage?: string
          /**
           * the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown.
           */
          successMessageParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it.
           */
          successMessageKey?: string
          /**
           * what to do when the server refuses the write with 409 (the object changed since the page read it): read the object again, compare what the page showed with what is there now, and when nothing the page showed changed, send the same write once more. Without it a 409 shows the error and stops. It fires only when the payload carries `metadata.resourceVersion` (without one a 409 can mean something else, such as `already exists`, and shows the error as before). The write is repeated ONCE: a second 409, an object that cannot be read, a `shown` that is empty or an `unchanged` that is not exactly `true` all stop with the error, and nothing is sent on a guess. The repeat sends the same payload with only `metadata.resourceVersion` replaced by the one just read, needs no second confirmation, and is its own entry in the audit log next to the refused one. When it stops because something changed, the person reads one sentence (`errorMessage`, `errorMessageKey` or `errorMessageCases` of the action win over it), the page's widgets read again, and what was typed in a form stays; `onErrorSetExtras` expressions can read `.shown` and `.current` besides `.response` and `.json`, so a chart can say in words WHAT changed. Applies to a single write: ignored with `ops` or `fanOutPath`.
           */
          onConflict?: {
            /**
             * `id` of a `resourcesRefs` item with verb GET for the same object; its answer is the current object (`.current`).
             */
            reread: string
            /**
             * what the page showed of the object: a map of texts, filled like any other field of the widget (a `widgetDataTemplate` entry reading the object the page read). A value that is not text is written as JSON text (`tojson`) and read back with `fromjson` in `unchanged`. It is the baseline `unchanged` compares with.
             */
            shown: {
              [k: string]: string
            }
            /**
             * a `${…}` jq expression over `.shown`, `.current` (the object read again) and `.json` (the request body). Only exactly `true` means nothing the page showed has changed, so the write is repeated; `false`, any other value or an expression that fails to evaluate means changed, and the action stops. Compare only what the page showed, for example `${ (.shown.data | fromjson) == (.current.data | with_entries(select(.key | startswith("rollout-")))) }`; a key added meanwhile is caught by comparing the whole map (`shown.data` holds that map as JSON text). Write a comparison, never an expression that returns text.
             */
            unchanged: string
          }
          /**
           * makes the action check that a write really took effect, for a server that answers 2xx while silently ignoring part of the request (a CRD that prunes a field it does not know, say). A `${…}` jq expression evaluated after a 2xx over the same input as `successMessage`: the object the server answered is `.response`, the request body is `.json`. The check passes only when the result is exactly `true`; `false`, any other value, or an expression that fails to evaluate is a failed check. Write a comparison (`==`, `!=`, `and`, `//`), never an expression that returns text: the answer is read as JSON, so the text "true" would also read as true. Wanting a field set: `${ .response.spec.disabled == true }`; wanting it false or removed: `${ (.response.spec.disabled // false) != true }`. When the check fails the person gets a WARNING with `verifyFailedMessage` instead of the success toast, and nothing that follows only a success (navigating away, closing the form) happens; the page is refreshed as after any write. Applies to a single write: it is refused with `ops`, `fanOutPath` or `onEventNavigateTo`.
           */
          verify?: string
          /**
           * what the warning says when `verify` fails. Unset: a generic text saying the write was accepted but the change did not take effect. Like `successMessage` it may be a `${…}` jq expression.
           */
          verifyFailedMessage?: string
          /**
           * the i18n message key for `verifyFailedMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `verifyFailedMessage` is shown, so keep writing it.
           */
          verifyFailedMessageKey?: string
          /**
           * the values for the placeholders of the message `verifyFailedMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `verifyFailedMessageKey`; if the message needs a value that is not here, `verifyFailedMessage` is shown.
           */
          verifyFailedMessageParams?: {
            [k: string]: number | string
          }
          /**
           * for a write to the person's OWN preferences (their saved layout, say): a click the person makes writes at once, with no write confirmation, because they just chose it on the page. The same action pressed on their behalf by an agent (Agentiko) keeps the standard write confirmation, with the words of `confirmation`. The write is audited either way, and carries no confirmation id when nobody confirmed it. Leave it unset for anything that is not the person's own setting.
           */
          confirmAgentOnly?: boolean
          /**
           * makes the success toast carry an Undo button. Pressed, it sends the SAME request again (same target, verb and payload) with the fields of `restore` put back, so it undoes what the action replaced: give it the values as they were, which a widgetDataTemplate fills from the data (forPath: actions.rest[0].undo.restore). The values are literal text, never `${…}`. The toast stays for ten seconds, or until Undo is pressed. Undo is a write like any other: it is audited and, unless the action sets `confirmAgentOnly`, it asks for the standard write confirmation.
           */
          undo?: {
            /**
             * the Undo button's text. Absent, "Undo".
             */
            label?: string
            /**
             * the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown.
             */
            labelParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it.
             */
            labelKey?: string
            /**
             * the payload fields the undo puts back, each as it was before the action
             */
            restore: {
              /**
               * path of the field in the request body
               */
              name: string
              /**
               * the field's value as it was, as literal text
               */
              value: string
            }[]
          }
          /**
           * url to navigate to after successful execution
           */
          onSuccessNavigateTo?: string
          /**
           * extras the page's other widgets read, set from the answer once the write succeeded: key -> a `${…}` jq expression over the same input as `successMessage` (the object the server answered is `.response`, the request body is `.json`), or plain text kept as written. They live in this page's memory only: never in the address bar or the history, never stored, and they ride in the body of the sibling widgets' reads, not their URL. A value that is a string, number or boolean is kept as text; anything else is kept as its JSON text. Each value is cut at 512 characters and at most 16 keys are kept, so put a flag or a short message here and a long result in a stored object the sibling reads. A sibling reads them as `.<key>` in its `widgetDataTemplate` (snowplow merges extras into the top level of the template data, and a key the data already has wins over an extra of the same name, so choose names the page's RESTActions do not use); setting one reloads every widget on the page. `slice` and `error` are refused, and so is any name a RESTAction on the page uses as a stage name or `errorKey` (snowplow answers that read with a 400): give the keys a distinctive prefix, such as `probe` Leaving the page clears them all, and a Form's `clearExtrasOnEdit` clears chosen ones when a value is edited. Nothing is set when the write fails (see `onErrorSetExtras`). Applies to a single write: ignored with `ops` or `fanOutPath`
           */
          onSuccessSetExtras?: {
            [k: string]: string
          }
          /**
           * the same as `onSuccessSetExtras`, for a write the server refused: key -> a `${…}` jq expression over the error body as `.response` (and the request body as `.json`), or plain text. Lets a sibling widget show why a probe failed. A transport failure with no answer sets nothing. Applies to a single write: ignored with `ops` (each op carries its own) or `fanOutPath`
           */
          onErrorSetExtras?: {
            [k: string]: string
          }
          /**
           * conditional navigation triggered by a specific event
           */
          onEventNavigateTo?: {
            /**
             * identifier of the awaited event reason
             */
            eventReason: string
            /**
             * url to navigate to when the event is received
             */
            url: string
            /**
             * the timeout in seconds to wait for the event
             */
            timeout?: number
            /**
             * Re-fetch the route table before navigating. Set it when the action creates its own destination — publishing a new page, for example — so the route exists by the time the navigation happens.
             */
            reloadRoutes?: boolean
            /**
             * message to display while waiting for the event
             */
            loadingMessage?: string
            /**
             * the values for the placeholders of the message `loadingMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `loadingMessageKey`; if the message needs a value that is not here, `loadingMessage` is shown.
             */
            loadingMessageParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `loadingMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `loadingMessage` is shown, so keep writing it.
             */
            loadingMessageKey?: string
          }
          /**
           * type of action to execute
           */
          type: 'rest'
          /**
           * array of headers as strings, format 'key: value'
           *
           * Items: key and value as a single, example: 'x-custom-header: value'
           */
          headers: string[]
          /**
           * static payload sent with the request
           */
          payload?: {
            [k: string]: unknown
          }
          /**
           * list of payload fields to override dynamically
           */
          payloadToOverride?: {
            /**
             * name of the field to override
             */
            name: string
            /**
             * value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. `{unix}` is that same moment as whole unix seconds (`1766400005`), for a name the click makes unique: every `{now}` and `{unix}` of one send is the same instant. It needs no form.
             */
            value: string
          }[]
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
          /**
           * reads what the action depends on right before it writes, and writes only if it still holds. Each entry of `reads` is a GET the portal makes with the person's own sign-in; its answer is `.read.<name>` (a list, in the order of the picked values, when the entry has `each`) next to `.json` in every `${…}` of the action: `payloadToOverride` (`.index` too, the place of the element, in a fan-out write), `ops` entries and their `when`, `mustHold`, and the `successMessage` of a single write. The order is: read, check `mustHold`, build what will be sent, the confirmation (it shows what will really be sent), the second factor if one is needed, then the reads run AGAIN right before the first write and what will be sent is built again; if `mustHold` no longer holds or anything to be sent is different, nothing is sent and the person is told. The `when` of an `ops` entry is part of that: it is decided again from the new answers. A set (`ops`, `fanOutPath`) that stopped part-way for a verification makes the same check again before it goes on, for the writes still to be sent. The set's own writes are there by then, so a read or a `mustHold` that holds only without them (an object that must not exist yet, or one the set has deleted) ends the set at that point: check only what the set doesn't change itself. The same check runs again right before the repeat that `onConflict` sends after a 409 (after the object is read again and compared): if it no longer holds, or anything to be sent is different, the repeat is not sent and the person is told. A READ NEVER WRITES: a read is a GET, and a RESTAction it names must have no step with a writing verb (the chart lint refuses one). ALL OR NOTHING: a read that does not answer 2xx, an answer that is not JSON, or a `mustHold` check that is not exactly `true` sends nothing, and the action never falls back to the values the page was loaded with. Works with a single write, with `ops` and with `fanOutPath`; not with `onEventNavigateTo`.
           */
          readFirst?: {
            /**
             * the GETs, made in this order; a `path` may read the answers of the entries before it as `.read.<name>`
             *
             * @minItems 1
             */
            reads: [
              {
                /**
                 * the name the answer is read by: `.read.<name>`. Unique in the list.
                 */
                name: string
                /**
                 * the path of the GET: text, or a `${…}` jq expression over `.json` (the submitted values) and `.read` (the entries before this one) that gives it. It must begin with `/call?`: the one way the portal reads, with the signed-in person's token. Anything else is refused as a wrong set-up and nothing is sent.
                 */
                path: string
                /**
                 * name of an ARRAY field in the submitted values: one GET per element, in the array's order, the element standing in for the field in `path`; `.read.<name>` is then a list in the same order. A field that is not among the submitted values has no elements, so the list is empty; one that holds something else than an array stops the action. Every read must answer 2xx, or nothing is sent.
                 */
                each?: string
              },
              ...{
                /**
                 * the name the answer is read by: `.read.<name>`. Unique in the list.
                 */
                name: string
                /**
                 * the path of the GET: text, or a `${…}` jq expression over `.json` (the submitted values) and `.read` (the entries before this one) that gives it. It must begin with `/call?`: the one way the portal reads, with the signed-in person's token. Anything else is refused as a wrong set-up and nothing is sent.
                 */
                path: string
                /**
                 * name of an ARRAY field in the submitted values: one GET per element, in the array's order, the element standing in for the field in `path`; `.read.<name>` is then a list in the same order. A field that is not among the submitted values has no elements, so the list is empty; one that holds something else than an array stops the action. Every read must answer 2xx, or nothing is sent.
                 */
                each?: string
              }[]
            ]
            /**
             * checks, made in this order after the reads (and again after the second reads). The first that does not hold stops the action with nothing sent, and says its own `message`. All of them must hold for the action to go on.
             */
            mustHold?: {
              /**
               * a `${…}` jq expression over `.json` (the submitted values), `.read` (the answers) and, for a fan-out, nothing else. It holds only when it gives exactly `true`; `false`, any other value, an expression that does not evaluate, or text that is not an expression stops the action with nothing sent.
               */
              that: string
              /**
               * what the person is told when THIS check does not hold. Unset: a generic sentence saying that what the action depends on is no longer as it was when the page was opened. Like `successMessage` it may be a `${…}` jq expression. `messageKey` names the catalog message for it, as for every text; unlike every other `messageParams`, a string value there that is a `${…}` jq expression over `.json` and `.read` is worked out when the check fails, so the sentence can name what was read (the one that was replaced).
               */
              message?: string
              /**
               * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
               */
              messageKey?: string
              /**
               * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
               */
              messageParams?: {
                [k: string]: number | string
              }
            }[]
          }
        }[]
        /**
         * service actions: change something in a service that is not the Kubernetes API, with the person's token. Fire one from a Button (`clickActionId`), a Form submit, a Dropdown item, or a Table or Listy row action (`rowActions[].actionId`). The browser sends the change to a service on the portal's own address that the installation lists (config `SERVICE_ACTIONS`); the request goes only to that service's path prefix, with the token in the `Authorization` header and no cookies. The body, confirmation, waiting state, messages, `errorMessageCases` and navigation are those of `rest`. Afterwards the page rereads what it shows. A public page can't use this action. A connection that breaks after the request was sent means nobody knows whether it was done: the page says so and rereads, and never sends again by itself. One request per click.
         */
        service?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * type of action to execute
           */
          type: 'service'
          /**
           * the name of a service the installation lists in its configuration (config `SERVICE_ACTIONS`), never an address. A service that is not listed is not reachable: the action is drawn disabled, with a reason, and nothing is sent.
           */
          service: string
          /**
           * the verb of the change. There is no GET: this action changes something.
           */
          method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'
          /**
           * where the change goes, relative to the service's path prefix, starting with `/`, e.g. `/groups/${id}/members`. Optional: without it the request goes to the prefix itself (no trailing slash is added: that is another address). A `${name}` placeholder takes a value from the row (a row action), the form's values (a Form submit) or the page's parameters, the row or form first and then the page, and is encoded as ONE path segment (a value that would become `.` or `..` is refused); text next to a placeholder is kept as written (`/resources/${namespace}/apps/v1/deployments/${name}`). A placeholder with no plain value (missing, empty, a list) sends nothing and tells the person: a change is never sent to a half-built address. The path is a template: a whole path computed by an expression is not accepted, because the check on where the person's token may go has to see its fixed part. It carries no `?` or `#` (use `query`), and a `..` or an encoded dot is refused.
           */
          path?: string
          /**
           * the query parameters of the request: name -> text. Names are written as is. A value may carry `${name}` placeholders (the same three sources as `path`) and is encoded as ONE value, so a deletion can send the number a person confirmed (`{"people": "${people}"}` gives `DELETE …/{id}?people=5`). A value with no plain value means nothing is sent.
           */
          query?: {
            [k: string]: string
          }
          /**
           * list of payload fields to override dynamically
           */
          payloadToOverride?: {
            /**
             * name of the field to override
             */
            name: string
            /**
             * value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. `{unix}` is that same moment as whole unix seconds (`1766400005`), for a name the click makes unique: every `{now}` and `{unix}` of one send is the same instant. It needs no form.
             */
            value: string
          }[]
          /**
           * whether user confirmation is required before triggering the action
           */
          requireConfirmation?: boolean
          /**
           * the words of the confirmation this action opens before it runs, written for the person deciding. It does not add a dialog: it changes the words of the one write confirmation that opens anyway (every POST, PUT, PATCH and DELETE, and a read-only action with requireConfirmation). When set, that dialog shows this title, message, optional alert and OK label, and folds its own technical facts (verb, resource, cluster, namespace and the YAML it will send) under a collapsed "What will be sent" disclosure. Without it, the dialog shows those facts as its body. Like any widgetData field it can be filled from widgetDataTemplate (forPath: actions.rest[0].confirmation).
           */
          confirmation?: {
            /**
             * the dialog title: a question naming what will happen, e.g. "Uninstall my-blueprint?"
             */
            title: string
            /**
             * the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown.
             */
            titleParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it.
             */
            titleKey?: string
            /**
             * one or two sentences under the title saying what the action does, e.g. "This removes the blueprint my-blueprint from the Platform."
             */
            message: string
            /**
             * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
             */
            messageParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
             */
            messageKey?: string
            /**
             * an antd Alert under the message, for what the person should know before confirming (e.g. the compositions created from a blueprint). Leave it out when there is nothing to say.
             */
            alert?: {
              /**
               * the Alert's type: warning (amber), info or error
               */
              type: 'warning' | 'info' | 'error'
              /**
               * the Alert's text, e.g. "1 composition was created from it."
               */
              message: string
              /**
               * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
               */
              messageParams?: {
                [k: string]: number | string
              }
              /**
               * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
               */
              messageKey?: string
              /**
               * the name of a field of the row this action fires from (a Table or List row action) whose value is a list: the Alert then names those objects, one line each, taken from the row that was clicked. Each entry is a name, or an object with `label` and optionally `href`, `tag`, and `tagKey` with `tagParams` for a tag in the viewer's language (the same as `items`). A long list shows its first entries and counts the rest. Used for a confirmation written once for every row, e.g. "Removing this registry affects" the blueprints that use it. The list is the row's whole list, so "and N more" counts from all of it, not from what a page has loaded; the row must carry it whole. The dialog cannot tell "nothing is affected" from "the list could not be read": without a list in the row it shows no lines. A page that may fail to read the list must say so itself, e.g. in the Alert's `message` computed from the same read. With `items` also set, `items` is what the Alert shows.
               */
              itemsFrom?: string
              /**
               * the objects the Alert is about, one line each under its text
               */
              items?: {
                /**
                 * the object's name
                 */
                label: string
                /**
                 * where the label links to; it opens in a new tab, so the confirmation stays open
                 */
                href?: string
                /**
                 * a short neutral tag after the label, e.g. the object's own state word (Ready, Paused)
                 */
                tag?: string
                /**
                 * the values for the placeholders of the message `tagKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tagKey`; if the message needs a value that is not here, `tag` is shown.
                 */
                tagParams?: {
                  [k: string]: number | string
                }
                /**
                 * the i18n message key for `tag`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tag` is shown, so keep writing it.
                 */
                tagKey?: string
                /**
                 * the colour of this item's tag, beside the tag's own word: `success`, `warning`, `error` or `default` (no colour). Any other value reads as `default`. It only colours the tag, so give the tag a word too
                 */
                tone?: 'success' | 'warning' | 'error' | 'default'
              }[]
            }
            /**
             * the form values this confirmation lists as old to new, one line each, so the person sees what a Save changes. Each entry names a field of the submitting Form and the words the person knows it by. The Form fills `from` (what the form opened with) and `to` (what is being saved) when it submits, and the dialog lists only the entries whose value changed. An action no Form submits has no form values, so lists nothing.
             */
            changes?: {
              /**
               * the Form field's name: the key the Form collects the value under
               */
              name: string
              /**
               * what the person calls the field, e.g. "Primary colour"
               */
              label: string
              /**
               * the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown.
               */
              labelParams?: {
                [k: string]: number | string
              }
              /**
               * the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it.
               */
              labelKey?: string
              /**
               * filled in by the Form, not authored: the value the form opened with; empty when the field had none
               */
              from?: string
              /**
               * filled in by the Form, not authored: the value being saved; empty when the field is now empty
               */
              to?: string
            }[]
            /**
             * at most eight answers of the submitting Form that this confirmation says in its own words, so a title or message can name what the person has just chosen ("Share with maria.verdi?"). Each entry fills one placeholder of the message that `titleKey` or `messageKey` names: the Form reads the answer as the person submits and hands it over as that placeholder's value; the sentence itself stays the catalog's. A name also written by hand in `titleParams` or `messageParams` is refused. A secret field is never read: the mask stands in its place. If an entry cannot be filled (the field is not in the Form, or it is a group, an object or a list of objects) nothing is filled and the dialog shows the literal `title` and `message`, which the chart always writes beside the keys. Read by the Form only.
             */
            fields?: {
              /**
               * the placeholder name in the message, e.g. `who` for `{who}`
               */
              param: string
              /**
               * the Form field whose answer fills it: the field's whole name as one key, else its path (`group.name`); a leaf, never a group
               */
              field: string
              /**
               * for a choice: `value` asks for the stored value (the const); absent, the option's title in the viewer's language
               */
              as?: 'value'
              /**
               * for a list: how many are named before `moreKey` says how many more (default 3)
               */
              maxItems?: number
              /**
               * for text: where it is cut with an ellipsis (default 80)
               */
              maxLength?: number
              /**
               * the catalog key of the message that names a list's rest, with `{head}` (also `{shown}`) and `{count}`; default `app.common.action-confirmation.list-more`
               */
              moreKey?: string
              /**
               * the catalog key of the word for an optional field left empty; default `app.common.action-confirmation.no-value` ("none")
               */
              emptyKey?: string
            }[]
            /**
             * asks the person to type a name before the OK button is enabled, so a destructive action cannot be confirmed by habit. The dialog shows an input labelled with the name to type; OK stays disabled until the typed text equals `value` exactly (surrounding spaces are ignored, capitals count). The dialog's own words come from the catalog, not from here. `value` may contain `${field}` placeholders, filled at click time from the row the action was fired on (Table and Listy rowActions) or from the submitting Form's values, so one action serves every row; a field that holds a list is said the way a person would ("a, b and c", "a, b, c and 4 more", "none"), never as JSON; the same `${field}` placeholders work in this confirmation's title, message, alert and OK label, and in the values of its `...Params`. If a placeholder in `value` cannot be filled, the action does not run and the person is told so: the gate is never dropped.
             */
            typeToConfirm?: {
              /**
               * the exact text the person must type, e.g. the object's name, or `${name}` to take it from the clicked row
               */
              value: string
              /**
               * optional: ask for the name only when a value of the row, or of the submitting Form, is one of these, e.g. `{"field": "replicas", "values": ["0"]}` for a form that also stops something. With any other value the dialog is the plain confirmation. If the field has no plain value the name is asked: the gate is only left out when the value is known.
               */
              when?: {
                /**
                 * the name of the field to look at
                 */
                field: string
                /**
                 * the values, as text, for which the name is asked
                 *
                 * @minItems 1
                 */
                values: [string, ...string[]]
              }
            }
            /**
             * the OK button's label: the verb the action performs, e.g. "Uninstall". The button is danger-styled when the write deletes, as without a confirmation
             */
            okLabel: string
            /**
             * the values for the placeholders of the message `okLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okLabelKey`; if the message needs a value that is not here, `okLabel` is shown.
             */
            okLabelParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `okLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okLabel` is shown, so keep writing it.
             */
            okLabelKey?: string
            /**
             * a line of text below the alert (below the message when there is no alert), e.g. what holds for what the alert does not list. Absent or empty: no line. It may carry `${field}` placeholders like the other words of the confirmation
             */
            note?: string
            /**
             * the values for the placeholders of the message `noteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noteKey`; if the message needs a value that is not here, `note` is shown.
             */
            noteParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `note`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `note` is shown, so keep writing it.
             */
            noteKey?: string
            /**
             * why the OK button cannot be used now. With text here the OK button stays locked, and says this text as its tooltip and to a screen reader; the same sentence is also drawn in the dialog, unless it already stands there (as the message, the alert's text or the note). Absent or empty: OK is usable. A locked OK without a reason cannot exist
             */
            okDisabledReason?: string
            /**
             * the values for the placeholders of the message `okDisabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okDisabledReasonKey`; if the message needs a value that is not here, `okDisabledReason` is shown.
             */
            okDisabledReasonParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `okDisabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okDisabledReason` is shown, so keep writing it.
             */
            okDisabledReasonKey?: string
          }
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
          /**
           * a message that will be displayed inside a toast in case of error
           */
          errorMessage?: string
          /**
           * the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it.
           */
          errorMessageKey?: string
          /**
           * the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown.
           */
          errorMessageParams?: {
            [k: string]: number | string
          }
          /**
           * what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change. For a `service` action the refusal is the service's own answer: `.response.message` and `.response.details.causes[]` are available to `when` and to the params, and the service's code is the start of the message (`in_use: …`), because `reason` can be shared by several codes.
           */
          errorMessageCases?: {
            /**
             * the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status.
             */
            status?: string
            /**
             * a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone.
             */
            when?: string
            /**
             * the i18n message key of the sentence to show, as `<area>.<widget>.<field>`.
             */
            key: string
            /**
             * the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives.
             */
            params?: {
              [k: string]: number | string
            }
            /**
             * the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`.
             */
            fallback?: string
          }[]
          /**
           * where a refusal's `details.causes[]` link to. A refusal can name what stands in the way, as the ordinary `{reason, field, message}` of a Kubernetes Status; for each cause whose `reason` has an entry here, the refusal shows it as a link to a page of the portal, with the cause's `message` as plain text beside it. A cause with no entry, or one that does not fit its entry, is shown as text. The action never guesses from the text.
           */
          causeLinks?: {
            /**
             * the `reason` of the cause this entry is for
             */
            reason: string
            /**
             * the portal page the cause links to: an absolute path of this portal (`/…`, never `//`), with `${part}` placeholders filled from `field` as `parts` and `split` say, each encoded as ONE path segment. Without `split` the whole `field` is the one placeholder `${field}`, which is what a name alone, or a full name that starts with a slash, uses.
             */
            path: string
            /**
             * the separator `field` is cut on, for a reason whose `field` has several parts (`/` for `namespace/name`). Omit it when `field` is one value.
             */
            split?: string
            /**
             * the names of the pieces `field` is cut into, in order, for the placeholders of `path`. `field` must give exactly this many pieces, or the cause is shown as text.
             */
            parts?: string[]
            /**
             * the text the cause shows in place of its `field`, as a sentence of its own ("Declared by ${name} in ${namespace}"). Write the pieces as placeholders: `${reason}`, and each name in `parts` (or `${field}` when there is no `split`). They are filled from the cause as plain text, never as markup. If one cannot be filled (the `field` does not cut into `parts`, or a piece is empty) the cause is shown as it would be without a `label`: its `field`, else its `reason`. With a `label` the service's own `message` is not repeated beside it. With `labelKey`, give `labelParams` the same placeholders (`{"name": "${name}"}`) for the catalog message's arguments.
             */
            label?: string
            /**
             * the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it.
             */
            labelKey?: string
            /**
             * the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown.
             */
            labelParams?: {
              [k: string]: number | string
            }
          }[]
          /**
           * a message that will be displayed inside a toast in case of success
           */
          successMessage?: string
          /**
           * the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it.
           */
          successMessageKey?: string
          /**
           * the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown.
           */
          successMessageParams?: {
            [k: string]: number | string
          }
          /**
           * url to navigate to after successful execution. A `${…}` jq expression over the answer (the object the service answered is `.response`), e.g. `/groups/${.response.id}`, for a change that creates something and answers its id.
           */
          onSuccessNavigateTo?: string
          /**
           * extras the page's other widgets read, set from the answer once the write succeeded: key -> a `${…}` jq expression over the same input as `successMessage` (the object the server answered is `.response`, the request body is `.json`), or plain text kept as written. They live in this page's memory only: never in the address bar or the history, never stored, and they ride in the body of the sibling widgets' reads, not their URL. A value that is a string, number or boolean is kept as text; anything else is kept as its JSON text. Each value is cut at 512 characters and at most 16 keys are kept, so put a flag or a short message here and a long result in a stored object the sibling reads. A sibling reads them as `.<key>` in its `widgetDataTemplate` (snowplow merges extras into the top level of the template data, and a key the data already has wins over an extra of the same name, so choose names the page's RESTActions do not use); setting one reloads every widget on the page. `slice` and `error` are refused, and so is any name a RESTAction on the page uses as a stage name or `errorKey` (snowplow answers that read with a 400): give the keys a distinctive prefix, such as `probe` Leaving the page clears them all, and a Form's `clearExtrasOnEdit` clears chosen ones when a value is edited. Nothing is set when the write fails (see `onErrorSetExtras`). Applies to a single write: ignored with `ops` or `fanOutPath`
           */
          onSuccessSetExtras?: {
            [k: string]: string
          }
          /**
           * the same as `onSuccessSetExtras`, for a write the server refused: key -> a `${…}` jq expression over the error body as `.response` (and the request body as `.json`), or plain text. Lets a sibling widget show why a probe failed. A transport failure with no answer sets nothing. Applies to a single write: ignored with `ops` or `fanOutPath`
           */
          onErrorSetExtras?: {
            [k: string]: string
          }
        }[]
        /**
         * copy-to-clipboard actions: copy a value the page holds, with a toast that says so. Fire one from a Button (`clickActionId`) or a Table or Listy row action (`rowActions[].actionId`); nothing is sent to the server.
         */
        copy?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * type of copy action
           */
          type: 'copy'
          /**
           * the exact text to put on the clipboard (a manifest, a command, a URL, an id). Fill it from data like any widgetData field (widgetDataTemplate, forPath: actions.copy[0].text). On a row action it may carry `${field}` placeholders, filled from the row the action was fired on; a placeholder with no plain value (missing, or a list) copies nothing and says so, never a half-filled text.
           */
          text: string
          /**
           * what the toast says once the text is copied. Unset: "Copied to the clipboard."
           */
          successMessage?: string
          /**
           * the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it.
           */
          successMessageKey?: string
          /**
           * the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown.
           */
          successMessageParams?: {
            [k: string]: number | string
          }
        }[]
        /**
         * dismiss actions: close the drawer or dialog the button stands in, without writing anything. Fire one from a Button (`clickActionId`), typically the Close of a record drawer. Unsaved input in the drawer still asks first. Outside a drawer or dialog it does nothing, and is not an error.
         */
        dismiss?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * type of dismiss action
           */
          type: 'dismiss'
        }[]
        /**
         * refresh actions: read data again where it is shown, without reloading the page and without writing anything. Fire one from a Button (`clickActionId`), typically the Retry beside a read that failed. With `resourceRefId` it reads again the widget that ref points at, and the RESTAction its data comes from; without one, every widget of the page. What the person typed or opened stays as it was.
         */
        refresh?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * type of refresh action
           */
          type: 'refresh'
          /**
           * optional: the identifier of the button's own resourcesRefs entry naming the widget to read again (the widget whose read failed). A ref the button does not carry is reported as a missing ref and nothing is read. Omit it to read again every widget of the page.
           */
          resourceRefId?: string
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
        }[]
        /**
         * client-side navigation actions
         */
        navigate?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
          /**
           * the identifier of the route to navigate to
           */
          path?: string
          /**
           * go back one step in the app's own history, to the page the person came from; `path` is where it goes when there is none (the page was opened by a link or a bookmark), so give both
           */
          back?: boolean
          /**
           * the key of a field of the row this action is fired from whose WHOLE value is the destination: an external URL (a change request, a ticket) or a route the server built. Used in place of `path`, so a `${field}` placeholder is not read as an expression. Only an http(s) URL (opened in a new tab with `noopener noreferrer`) or an in-app route (starts with a single `/`) is followed; any other value (`javascript:`, `data:`, `//host`), an empty one, or an action fired from no row is refused with one sentence and goes nowhere. Wins over `path` when both are set.
           */
          pathValueKey?: string
          /**
           * query parameters added to the address when the person clicks: parameter name -> a message key of the catalog. Each value is the catalog text in the viewer's language, URL-encoded. A key the catalog does not have adds nothing to the address (the key's name is never shown as text). A parameter the `path` already carries keeps the `path`'s value. For an action that only names the words to hand on, such as a subject; not for data.
           */
          queryKeys?: {
            [k: string]: string
          }
          /**
           * the values for the placeholders of the messages `queryKeys` names, by query parameter name: `{"body": {"name": "orders", "state": "failed"}}` fills `{name}` and `{state}` of the message `queryKeys.body` names. Read only with `queryKeys`. One built-in value is always there and cannot be set here: `pageAddress`, the address of the page that is open (its origin and path, without the query and the fragment, which can hold filters and personal data). Use a code and an ICU `select` in the message to say a state in each language, and a `yes`/`no` value to leave a line out. The text is cut at a length that keeps the encoded address short, ending with an ellipsis.
           */
          queryMessageValues?: {
            [k: string]: {
              [k: string]: number | string
            }
          }
          /**
           * whether user confirmation is required before navigating
           */
          requireConfirmation?: boolean
          /**
           * type of navigation action
           */
          type: 'navigate'
        }[]
        /**
         * actions to open side drawer components
         */
        openDrawer?: {
          /**
           * unique identifier for the drawer action
           */
          id: string
          /**
           * type of drawer action
           */
          type: 'openDrawer'
          /**
           * the identifier of the k8s custom resource that should be represented
           */
          resourceRefId: string
          /**
           * whether user confirmation is required before opening
           */
          requireConfirmation?: boolean
          /**
           * drawer size to be displayed
           */
          size?: 'default' | 'large'
          /**
           * title shown in the drawer header. `${field}` placeholders are filled from the row the action was fired for (as in a confirmation's text), e.g. `Delete secrets · ${name}`; a placeholder the row has no value for is left out together with the separator before it.
           */
          title?: string
          /**
           * the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown.
           */
          titleParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it.
           */
          titleKey?: string
          /**
           * optional, for a row action of a Table or List: the name of a field of the row that holds a catalog message KEY for the drawer title, so the title reads in the viewer's language in the row's own words (as a Listy item's `primaryTextKeyField` does). Where the row has no such field or the catalog has no entry for it, `title` is shown.
           */
          titleKeyField?: string
          /**
           * optional, with `titleKeyField`: the name of a field of the row holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`.
           */
          titleParamsField?: string
          /**
           * request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before.
           */
          extras?: {
            /**
             * the name of the row field (a column's valueKey) this extra takes its value from
             */
            [k: string]: string
          }
          /**
           * request extras whose VALUES the server wrote: for a Button, Card or any widget that is not a row of a Table or List and so has no row to take values from (use `extras` for a row). An object whose KEYS are the extras names the opened widgets read and whose VALUES are the text each takes, as written; fill it from the widget's own data with a `widgetDataTemplate` entry whose `forPath` is `actions.openDrawer[0].extrasValues.<key>` (or `openModal`), e.g. the name and namespace of the object the widget shows. They reach the opened widgets exactly like `extras` (the request of EVERY widget inside the drawer or modal, at the top level of its template data, so the same `spec.keyExtras` and key-naming rules apply), and win over `extras` of the same name. A value that is not text, or is empty, is left out, and at most 16 keys are kept, each cut at 512 characters; nothing is interpreted, so any characters are passed as they are. Without any value the widget opens exactly as before.
           */
          extrasValues?: {
            /**
             * the text this extra takes, as the server wrote it
             */
            [k: string]: string
          }
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
        }[]
        /**
         * actions to open modal dialog components
         */
        openModal?: {
          /**
           * unique identifier for the modal action
           */
          id: string
          /**
           * type of modal action
           */
          type: 'openModal'
          /**
           * the identifier of the k8s custom resource that should be represented
           */
          resourceRefId: string
          /**
           * whether user confirmation is required before opening
           */
          requireConfirmation?: boolean
          /**
           * title shown in the modal header. `${field}` placeholders are filled from the row the action was fired for (as in a confirmation's text), e.g. `Delete secrets · ${name}`; a placeholder the row has no value for is left out together with the separator before it.
           */
          title?: string
          /**
           * the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown.
           */
          titleParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it.
           */
          titleKey?: string
          /**
           * request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before.
           */
          extras?: {
            /**
             * the name of the row field (a column's valueKey) this extra takes its value from
             */
            [k: string]: string
          }
          /**
           * request extras whose VALUES the server wrote: for a Button, Card or any widget that is not a row of a Table or List and so has no row to take values from (use `extras` for a row). An object whose KEYS are the extras names the opened widgets read and whose VALUES are the text each takes, as written; fill it from the widget's own data with a `widgetDataTemplate` entry whose `forPath` is `actions.openDrawer[0].extrasValues.<key>` (or `openModal`), e.g. the name and namespace of the object the widget shows. They reach the opened widgets exactly like `extras` (the request of EVERY widget inside the drawer or modal, at the top level of its template data, so the same `spec.keyExtras` and key-naming rules apply), and win over `extras` of the same name. A value that is not text, or is empty, is left out, and at most 16 keys are kept, each cut at 512 characters; nothing is interpreted, so any characters are passed as they are. Without any value the widget opens exactly as before.
           */
          extrasValues?: {
            /**
             * the text this extra takes, as the server wrote it
             */
            [k: string]: string
          }
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
          /**
           * the custom width of the value, which should be used by setting the 'custom' value inside the 'size' property
           */
          customWidth?: string
          /**
           * sets the Modal size, 'default' is 520px, 'large' is 80% of the screen width, 'fullscreen' is 100% of the screen width, 'custom' should be used with the 'customWidth' property
           */
          size?: 'default' | 'large' | 'fullscreen' | 'custom'
        }[]
      }
      /**
       * live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget.
       */
      watch?: {
        /**
         * group/version, e.g. composition.krateo.io/v1alpha1
         */
        apiVersion: string
        /**
         * e.g. DemoClaim
         */
        kind: string
        /**
         * scope to a namespace; omit to match any
         */
        namespace?: string
        /**
         * a specific object; omit to match any object of this kind ("GVR-level")
         */
        name?: string
      }[]
      /**
       * optional: the valueKey of a cell that marks the row as SELECTED. A row whose cell at this key has `stringValue` "true" is drawn in the selected background and announced as selected (aria-selected on a plain row, aria-current on a row that navigates, which is a button); every other row is as before. The RESTAction decides which row, from the page's own filter (e.g. the ?projects= a row's click set), so the row stays marked as the page is shared or reloaded. The cell needs no column. Unset, no row is marked and the table is drawn exactly as without it.
       */
      rowSelectedKey?: string
    }
    /**
     * The resources this widget references by id. Each entry is resolved server-side and its endpoint handed to the widget; entries the caller may not read are removed before the widget renders, so a denied reference reads as absence rather than as an error.
     */
    resourcesRefs?: {
      /**
       * One referenced resource. The widget addresses it by its `id`, never by name.
       */
      items: {
        /**
         * Set server-side: whether the caller may perform this verb. False entries are stripped before the widget renders and are never authored by hand.
         */
        allowed?: boolean
        /**
         * Group and version of the referenced resource, for example `widgets.templates.krateo.io/v1beta1`.
         */
        apiVersion?: string
        /**
         * The author-chosen handle this widget uses to reference the resource, matching a resourceRefId in widgetData.
         */
        id: string
        /**
         * Name of the referenced resource.
         */
        name?: string
        /**
         * Namespace of the referenced resource.
         */
        namespace?: string
        /**
         * Body sent with a mutating verb. Ignored for a GET.
         */
        payload?: {
          [k: string]: unknown
        }
        /**
         * Plural resource name, for example `paragraphs`.
         */
        resource?: string
        /**
         * HTTP verb used to resolve the reference. GET for a read; a mutating verb makes this a write the widget can dispatch.
         */
        verb?: 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'GET'
        /**
         * Server-side paging for this reference: the widget receives one page rather than the whole list.
         */
        slice?: {
          /**
           * Number of items to skip before the returned page.
           */
          offset?: number
          /**
           * One-based page number to return.
           */
          page: number
          /**
           * Maximum items in the returned page.
           */
          perPage: number
          /**
           * Opaque continuation token from a previous response, used to fetch the next page.
           */
          continue?: boolean
          [k: string]: unknown
        }
        [k: string]: unknown
      }[]
      [k: string]: unknown
    }
    /**
     * Binds this widget to a RESTAction whose response feeds the widgetDataTemplate and resourcesRefsTemplate expressions. Omit it for a widget whose data is entirely static.
     */
    apiRef?: {
      /**
       * Name of the RESTAction resource to call.
       */
      name: string
      /**
       * Namespace of the RESTAction resource.
       */
      namespace: string
    }
    /**
     * Per-field overrides evaluated against the apiRef response, so one authored widget can render live cluster data. Each entry replaces one value inside widgetData.
     */
    widgetDataTemplate?: {
      /**
       * Dot-path inside widgetData whose value this expression replaces, for example `items[0].title`.
       */
      forPath?: string
      /**
       * A jq expression evaluated server-side against the apiRef response. Its result replaces the value at forPath.
       */
      expression?: string
    }[]
    /**
     * Generates resourcesRefs entries from the apiRef response — one per element the iterator yields — so a widget can reference a list whose length it does not know when authored.
     */
    resourcesRefsTemplate?: {
      /**
       * A jq expression selecting the array in the apiRef response to iterate over.
       */
      iterator?: string
      /**
       * The resourcesRefs entry emitted for each iterated element; its fields may interpolate that element.
       */
      template?: {
        /**
         * Group and version of the referenced resource, for example `widgets.templates.krateo.io/v1beta1`.
         */
        apiVersion?: string
        /**
         * The author-chosen handle this widget uses to reference the resource, matching a resourceRefId in widgetData.
         */
        id?: string
        /**
         * Name of the referenced resource.
         */
        name?: string
        /**
         * Namespace of the referenced resource.
         */
        namespace?: string
        /**
         * Body sent with a mutating verb. Ignored for a GET.
         */
        payload?: {
          [k: string]: unknown
        }
        /**
         * Plural resource name, for example `paragraphs`.
         */
        resource?: string
        /**
         * HTTP verb used to resolve the reference. GET for a read; a mutating verb makes this a write the widget can dispatch.
         */
        verb?: 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'GET'
      }
    }[]
  }
}
