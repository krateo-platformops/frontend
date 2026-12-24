export interface Progress {
  /**
   * Widget API version.
   */
  version: string
  /**
   * Progress displays the completion status of an operation as a line, circle or dashboard gauge
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * The properties Progress renders. Where Progress wraps an antd component these are antd's own prop names, so antd's documentation for that component describes them.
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
       * the completion percentage (0-100). Give `percent` or `segments`; with `segments` it is ignored.
       */
      percent?: number
      /**
       * the visual type of the progress indicator
       */
      type?: 'line' | 'circle' | 'dashboard'
      /**
       * the status of the progress indicator
       */
      status?: 'success' | 'exception' | 'normal' | 'active'
      /**
       * the colour of the progress stroke: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode
       */
      strokeColor?:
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
       * whether to display the progress value text
       */
      showInfo?: boolean
      /**
       * the size of the progress indicator
       */
      size?: 'default' | 'small'
      /**
       * render the progress as a discrete number of steps
       */
      steps?: number
      /**
       * a line drawn in parts, each its own colour, for a whole made of states ("6 Ready · 1 Converging"): the bar is one track and each segment fills `percent` of it, in order, in its `color`, with a legend under the bar, left-aligned, one entry per segment (a dot in the segment's colour and its `label`, which is the words, so colour is never the only signal). The segments' percents add up to at most 100; a sum above 100 is cut at the end of the track. Give `percent` or `segments` (one of the two is required); with both, `segments` wins and `percent`, `type`, `steps` and `status` draw nothing; `label` and `description` still show.
       */
      segments?: {
        /**
         * the share of the track this segment fills (0-100)
         */
        percent: number
        /**
         * the segment's colour: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode
         */
        color:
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
         * the legend entry's words, e.g. "6 Ready"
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
      }[]
      /**
       * optional primary readout rendered below the indicator, tinted in the strokeColor (e.g. a circle gauge's "Healthy · 100% converged" headline)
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
       * optional secondary readout (muted graphite) rendered under `label` (e.g. "all conditions True")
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
