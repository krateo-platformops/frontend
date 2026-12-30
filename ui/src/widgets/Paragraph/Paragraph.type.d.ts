export interface Paragraph {
  /**
   * Widget API version.
   */
  version: string
  /**
   * Paragraph is a simple component used to display a block of text
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * The properties Paragraph renders. Where Paragraph wraps an antd component these are antd's own prop names, so antd's documentation for that component describes them.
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
       * the content of the paragraph (the antd Typography children, as text). A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"). Never a time formatted in jq: it is in UTC, and an age is frozen in snowplow's cache.
       */
      text: string
      /**
       * the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown.
       */
      textParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it.
       */
      textKey?: string
      /**
       * links drawn inside the text, where it names them, for a sentence that points somewhere ("48 of 120 shown · {all}"). Each entry's `token` is a placeholder written in the text as `{<token>}`; the paragraph writes the link there, in its own line. With `textKey`, pass the placeholder through as a param so the catalog message can place it: `textParams: {"all": "{all}"}`. A path of this portal opens in the same tab through the router, and a page the person cannot open is drawn as the link's words only; anything else opens in a new tab. A placeholder with no entry is left as written; an entry whose placeholder is not in the text is not drawn. Omit it for a text with no link in it.
       */
      textLinks?: {
        /**
         * the placeholder name used in the text as `{<token>}`; letters, digits, `-` and `_`.
         */
        token: string
        /**
         * the link's text
         */
        label: string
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
        /**
         * where the link goes: a path of this portal (`/compositions?namespace=acme`) opens in the same tab through the router; anything else opens in a new tab.
         */
        href: string
      }[]
      /**
       * when set, render as an antd Typography.Title heading of this level (h1-h5) instead of a body paragraph
       */
      level?: 1 | 2 | 3 | 4 | 5
      /**
       * antd Typography type
       */
      type?: 'secondary' | 'success' | 'warning' | 'danger'
      /**
       * render style variant. eyebrow renders a small uppercase mono section caption (IBM Plex Mono letter-spaced muted) for page-header / panel eyebrows
       */
      variant?: 'eyebrow'
      /**
       * the text size. Absent: the size the widget has always had (the body size, and the small size of a `type: secondary` line). `small` is the smaller size for a note, a hint, a footnote or a "show more" line under the main text, on any Paragraph
       */
      size?: 'small'
      /**
       * antd Typography strong
       */
      strong?: boolean
      /**
       * antd Typography italic
       */
      italic?: boolean
      /**
       * counts this browser finishes with a value only the session holds, so the value never goes to the server. Written by widgetDataTemplate and applied before the widget is drawn. The server gives per series either every event time (`times`) or how many events each UTC day has (`days`); when the day of the session value has events, or nothing would be shown, the widget is read again with that day alone in the extra `sessionDay`
       */
      sessionPick?: {
        /**
         * the session value, by name. Known: `previousLogin`, the time of the previous sign-in. Another name is ignored
         */
        value: string
        /**
         * where in widgetData the result is written: a dot path, a number for a list entry (`dataSource.0.descriptionParams.count`)
         */
        into: string
        /**
         * for an entry with no counts: the text written at `into`, with `{value}` replaced by the session value. Without it the value is written as it is
         */
        format?: string
        /**
         * the name of the series: how an entry of the first read finds its entry in the read of the day
         */
        key?: string
        /**
         * a list entry of widgetData (`dataSource.0`) removed when the count is 0, when the series was not read, or when there is no usable value
         */
        removeWhenZero?: string
        /**
         * the times of the events, epoch milliseconds, equal times repeated
         */
        times?: number[]
        /**
         * a second list of times whose count after the value is subtracted
         */
        minus?: number[]
        /**
         * how many events each UTC day has (`YYYY-MM-DD` as key)
         */
        days?: {
          [k: string]: number
        }
        /**
         * as `days`, for the series whose count is subtracted
         */
        minusDays?: {
          [k: string]: number
        }
        /**
         * in the read of a day: the number of events after that day, from the same reading as `times`
         */
        later?: number
        /**
         * as `later`, for the series whose count is subtracted
         */
        minusLater?: number
      }[]
      /**
       * true: with no text (and no details) the paragraph is not drawn at all, with no empty line and no gap; a widget around it with `hideWhenEmpty` counts it as empty. Unset or false: drawn as before
       */
      hideWhenEmpty?: boolean
      /**
       * antd Typography underline
       */
      underline?: boolean
      /**
       * antd Typography delete (strikethrough)
       */
      delete?: boolean
      /**
       * antd Typography code
       */
      code?: boolean
      /**
       * antd Typography mark (highlight)
       */
      mark?: boolean
      /**
       * antd Typography disabled
       */
      disabled?: boolean
      /**
       * antd Typography copyable
       */
      copyable?: boolean
      /**
       * keep the text to one line, cut with an ellipsis (…) where it does not fit. The line breaks in the text are not kept on that line. Omit it to let the text wrap.
       */
      ellipsis?: boolean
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
