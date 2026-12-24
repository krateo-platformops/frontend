export interface Alert {
  /**
   * Alert displays an inline contextual message
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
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
     * The properties Alert renders. Where Alert wraps an antd component these are antd's own prop names, so antd's documentation for that component describes them.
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
       * the alert title. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"). Never a time formatted in jq: it is in UTC, and an age is frozen in snowplow's cache.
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
       * the alert detail text. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"). Never a time formatted in jq: it is in UTC, and an age is frozen in snowplow's cache.
       */
      description?: string
      /**
       * the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown.
       */
      descriptionParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it.
       */
      descriptionKey?: string
      /**
       * the alert severity
       */
      type?: 'success' | 'info' | 'warning' | 'error'
      /**
       * whether to show the severity icon
       */
      showIcon?: boolean
      /**
       * render as a full-width banner
       */
      banner?: boolean
      /**
       * whether the alert can be dismissed
       */
      closable?: boolean
      /**
       * a denser alert: tighter padding and a smaller icon, with the description on the title's line, after a dot, when it fits, and under the title when it does not. Unset, the alert is drawn as ever.
       */
      compact?: boolean
      /**
       * a short reason drawn beside the title as a tag in the alert's own type colour, for example `CrashLoopBackOff`. Omit it for no tag.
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
       * the full message, folded inside the alert under a collapsed "Details" disclosure; plain text, line breaks kept. Omit it for no disclosure.
       */
      details?: string
      /**
       * the values for the placeholders of the message `detailsKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `detailsKey`; if the message needs a value that is not here, `details` is shown.
       */
      detailsParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `details`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `details` is shown, so keep writing it.
       */
      detailsKey?: string
      /**
       * buttons drawn inside the alert, at its end: each entry names a widget (a Button) in spec.resourcesRefs, so its action, its confirmation and its denied state are the Button's own. An entry the caller may not use draws nothing. Omit it for no buttons.
       */
      actions?: {
        /**
         * Handle of the Button to render here, matching an `id` in spec.resourcesRefs.
         */
        resourceRefId: string
      }[]
      /**
       * with `actions`: where the buttons sit. auto (default): at the alert's end beside the text, and on a row of their own under the text, left-aligned and wrapping, when the alert's own container is narrower than about 480px (a side column, a drawer), where beside the text they left the description a word per line. end: always at the end. below: always under the text.
       */
      actionsPlacement?: 'auto' | 'end' | 'below'
      /**
       * the text of the button that opens `detailsItems`. Omit it for "Details".
       */
      detailsLabel?: string
      /**
       * the i18n message key for `detailsLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `detailsLabel` is shown, so keep writing it.
       */
      detailsLabelKey?: string
      /**
       * the values for the placeholders of the message `detailsLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `detailsLabelKey`; if the message needs a value that is not here, `detailsLabel` is shown.
       */
      detailsLabelParams?: {
        [k: string]: number | string
      }
      /**
       * a "Details" disclosure under the text, holding a list: closed until opened, reached and toggled by keyboard. Each item is a line of text, and a link when it has an `href`. Use it for the long tail a sentence points at (the resources that have no health signal) and not for the sentence itself. Omit it for no disclosure.
       */
      detailsItems?: {
        /**
         * the item's text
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
        /**
         * where the item goes: a path of this portal opens in the same tab through the router; anything else opens in a new tab. Omit it for plain text.
         */
        href?: string
      }[]
      /**
       * short lines drawn inside the alert's box under the description, as a compact list, one per entry; plain text. The widget has no length limit of its own, the page decides how many to send. Omit it for no list.
       */
      rows?: string[]
      /**
       * the same lines as `rows`, each as an object so its text can be a catalog message: `text` is the line (the English fallback), `textKey` the i18n message key for it and `textParams` the values for its placeholders. Drawn in the same list, after any `rows`, with the same `rowsMonospace` and `rowsFold`. Omit it to use `rows`.
       */
      rowItems?: {
        /**
         * the line, plain text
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
        /**
         * where the line goes, so it is a link: a path of this portal opens in the same tab through the router; anything else opens in a new tab. The same rule as `detailsItems[].href`. Omit it for plain text.
         */
        href?: string
      }[]
      /**
       * draw the rows in the monospace font, for paths, keys and other identifiers. Default false.
       */
      rowsMonospace?: boolean
      /**
       * fold the rows under a disclosure button with this label instead of drawing them straight away. Omit it and the rows are always shown, with no disclosure. The page decides when to fold; the widget has no threshold.
       */
      rowsFold?: {
        /**
         * the disclosure button's text, for example `Show the 14 fields`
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
         * whether the rows start expanded. Default false.
         */
        open?: boolean
      }
    }
    /**
     * Per-field overrides evaluated against the apiRef response, so one authored widget can render live cluster data. Each entry replaces one value inside widgetData.
     */
    widgetDataTemplate?: {
      /**
       * A jq expression evaluated server-side against the apiRef response. Its result replaces the value at forPath.
       */
      expression?: string
      /**
       * Dot-path inside widgetData whose value this expression replaces, for example `items[0].title`.
       */
      forPath?: string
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
  /**
   * Widget API version.
   */
  version: string
}
