export interface Select {
  /**
   * Widget API version.
   */
  version: string
  /**
   * Select is a form-control widget wrapping Ant Design Select. It renders inside a Form widget's context and binds its value by `name`.
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * The properties Select renders. Where Select wraps an antd component these are antd's own prop names, so antd's documentation for that component describes them.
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
       * form field key — antd Form.Item `name`
       */
      name: string
      /**
       * antd Form.Item `label`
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
       * add a required validation rule
       */
      required?: boolean
      /**
       * antd Form.Item `initialValue`. On a URL-bound Select (`queryParam`, single mode) it is the value the Select stands for while the address lacks `?<queryParam>=`: shown, and read by every widget on the page as `<queryParam>=<defaultValue>` in its extras, without being written to the address. Clearing then writes `<queryParam>=*` (all), so a cleared Select does not return to the default.
       */
      defaultValue?: string
      /**
       * antd Select `options`
       */
      options: {
        /**
         * option label (defaults to value)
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
         * option value
         */
        value: string
        /**
         * antd option `disabled`
         */
        disabled?: boolean
        /**
         * the heading this option is listed under (antd OptGroup). Options of one group are drawn together, groups in the order they first appear; options without one have no heading. One select lists every group's options alike
         */
        group?: string
        /**
         * the values for the placeholders of the message `groupKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `groupKey`; if the message needs a value that is not here, `group` is shown.
         */
        groupParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `group`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `group` is shown, so keep writing it.
         */
        groupKey?: string
        /**
         * what the value is called elsewhere, drawn muted at the row's end and read with the label (a tenant's namespace: "team-a", "tenant-a")
         */
        hint?: string
        /**
         * the values for the placeholders of the message `hintKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `hintKey`; if the message needs a value that is not here, `hint` is shown.
         */
        hintParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `hint`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `hint` is shown, so keep writing it.
         */
        hintKey?: string
        /**
         * a short note drawn under this option's group heading, in the normal font (the first option of a group that sets it supplies it). Without it the heading stands alone
         */
        groupNote?: string
        /**
         * the values for the placeholders of the message `groupNoteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `groupNoteKey`; if the message needs a value that is not here, `groupNote` is shown.
         */
        groupNoteParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `groupNote`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `groupNote` is shown, so keep writing it.
         */
        groupNoteKey?: string
        /**
         * this option stands for a whole class of things ("Platform"), not for one of a kind. In the multi-select panel it is drawn below the scrolling list, behind a line, always in view; in the closed control it is named by itself and the other picked values follow in `summaryWith`; and with such an option the master row shows no figure, since "all" is then more than the options listed
         */
        standalone?: boolean
        /**
         * how many items carry this value (a facet count), shown beside the label and read as part of the option's accessible name ("Alert, 47"). When options carry counts, the multi-select panel's master row shows their sum instead of the number of options.
         */
        count?: number
      }[]
      /**
       * antd Select `mode`
       */
      mode?: 'multiple' | 'tags'
      /**
       * antd Select `placeholder`
       */
      placeholder?: string
      /**
       * the values for the placeholders of the message `placeholderKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `placeholderKey`; if the message needs a value that is not here, `placeholder` is shown.
       */
      placeholderParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `placeholder`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `placeholder` is shown, so keep writing it.
       */
      placeholderKey?: string
      /**
       * antd Select `prefix`: text drawn inside the trigger before the value, e.g. the facet name ("Kind"), so a row of filter Selects reads "Kind · All", "Repo · All".
       */
      prefix?: string
      /**
       * the values for the placeholders of the message `prefixKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `prefixKey`; if the message needs a value that is not here, `prefix` is shown.
       */
      prefixParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `prefix`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `prefix` is shown, so keep writing it.
       */
      prefixKey?: string
      /**
       * antd Select `size`
       */
      size?: 'small' | 'middle' | 'large'
      /**
       * antd Select `disabled`
       */
      disabled?: boolean
      /**
       * the tab keys of the page's Tabs widget on which this control is disabled: while the open tab is one of them (matched by its stable `key`, else its label, case-insensitive) the control is drawn disabled, and enabled on every other tab. Client-side: the open tab is read from the page, so switching tabs changes nothing in the data and refetches nothing. Use it for a control that sits above the Tabs and has no effect on some of them (a time range over a tab that shows the current state). Say why with `disabledOnTabsReason`.
       */
      disabledOnTabs?: string[]
      /**
       * why the control is disabled on a tab listed in `disabledOnTabs`, one plain sentence ("The range does not apply to Components"). Drawn on hover and focus beside the control while it is disabled that way.
       */
      disabledOnTabsReason?: string
      /**
       * the i18n message key for `disabledOnTabsReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `disabledOnTabsReason` is shown, so keep writing it.
       */
      disabledOnTabsReasonKey?: string
      /**
       * the values for the placeholders of the message `disabledOnTabsReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `disabledOnTabsReasonKey`; if the message needs a value that is not here, `disabledOnTabsReason` is shown.
       */
      disabledOnTabsReasonParams?: {
        [k: string]: number | string
      }
      /**
       * antd Select `allowClear`
       */
      allowClear?: boolean
      /**
       * when set, the Select is STANDALONE and URL-query-bound (not a Form.Item control): its value reads from / writes to this URL search param (e.g. 'project'), flowing to server-side `extras` like RangePicker. Omit for the default Form control behavior.
       */
      queryParam?: string
      /**
       * how several picked values read in the closed control, with {count} replaced ("{count} namespaces"); one reads as its label (URL-bound `mode: multiple` only). Absent, each picked value is a removable tag
       */
      summary?: string
      /**
       * the values for the placeholders of the message `summaryKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `summaryKey`; if the message needs a value that is not here, `summary` is shown.
       */
      summaryParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `summary`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `summary` is shown, so keep writing it.
       */
      summaryKey?: string
      /**
       * the footnote under the multi-select panel's Clear / Apply (URL-bound `mode: multiple` only). Absent or empty, the panel draws no footnote: the page author writes the sentence, there is no default.
       */
      panelFooter?: string
      /**
       * the values for the placeholders of the message `panelFooterKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `panelFooterKey`; if the message needs a value that is not here, `panelFooter` is shown.
       */
      panelFooterParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `panelFooter`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `panelFooter` is shown, so keep writing it.
       */
      panelFooterKey?: string
      /**
       * how several picked values read in the closed control when one of them is `standalone`: `{standalone}` is that option's label and `{rest}` the others, as `summary` ("{standalone} and {rest}" reads "Platform and 2 tenants"; one other reads as its own label)
       */
      summaryWith?: string
      /**
       * the values for the placeholders of the message `summaryWithKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `summaryWithKey`; if the message needs a value that is not here, `summaryWith` is shown.
       */
      summaryWithParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `summaryWith`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `summaryWith` is shown, so keep writing it.
       */
      summaryWithKey?: string
      /**
       * whether the multi-select panel draws its heading (the `label`) above the master row. Default true; false when the master row already says what the list is
       */
      panelHeading?: boolean
      /**
       * the text of the search field, with {count} replaced by the number of options ("Search {count} tenants"); used with `searchFrom`
       */
      searchPlaceholder?: string
      /**
       * the values for the placeholders of the message `searchPlaceholderKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `searchPlaceholderKey`; if the message needs a value that is not here, `searchPlaceholder` is shown.
       */
      searchPlaceholderParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `searchPlaceholder`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `searchPlaceholder` is shown, so keep writing it.
       */
      searchPlaceholderKey?: string
      /**
       * from this many options the multi-select panel has a search field and says how many there are. Absent, no search
       */
      searchFrom?: number
      /**
       * how many items the top "all" row says it covers, drawn beside it. Absent, the figure is what it was: the sum of the options' counts when they carry counts, else the number of options. Set it when the options are not the things being counted (several rows can stand for one item). No figure is drawn beside a pinned `standalone` option
       */
      allCount?: number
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
