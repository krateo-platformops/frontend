export interface Steps {
  /**
   * Widget API version.
   */
  version: string
  /**
   * Steps displays a sequence of numbered steps that guide the user through a process
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * The properties Steps renders. Where Steps wraps an antd component these are antd's own prop names, so antd's documentation for that component describes them.
     */
    widgetData: {
      /**
       * a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing.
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
       * the resource plurals this container may hold as children. Typed loosely on purpose — the per-widget enums drifted and enforced nothing; containment is checked by the chart lint (design rule X5) against the real widget registry.
       */
      allowedResources?: string[]
      /**
       * the index of the current step (0-based)
       */
      current?: number
      /**
       * the step to show as current (0-based) while a Form on the same page shows its Result (the outcome that replaces the form after a submit: `submitPost.results`). Not an antd prop: a wizard's header and its Form are separate widgets, and this is how the header follows the outcome ("Check your inbox" is step 2). A Result wins over a Review. Unset, `current` never changes.
       */
      resultCurrent?: number
      /**
       * the step to show as current (0-based) while a Form on the same page shows its Review step (`reviewBeforeSubmit`). Not an antd prop: a wizard's header and its Form are separate widgets, and this is how the header follows the review. Unset, `current` never changes.
       */
      reviewCurrent?: number
      /**
       * the steps to display
       */
      items: {
        /**
         * the title of the step. A time in it is a token the browser writes, in the viewer's language and time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}`, `{age:…}` ("4 days"), `{moment:…}` or `{date:…}` ("4 Nov"). Never a time formatted in jq.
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
         * a short eyebrow label shown ABOVE the title (e.g. `Step 1`) — rendered mono/uppercase
         */
        eyebrow?: string
        /**
         * the values for the placeholders of the message `eyebrowKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `eyebrowKey`; if the message needs a value that is not here, `eyebrow` is shown.
         */
        eyebrowParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `eyebrow`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `eyebrow` is shown, so keep writing it.
         */
        eyebrowKey?: string
        /**
         * the description of the step. A time in it is a token the browser writes, in the viewer's language and time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}`, `{age:…}` ("4 days"), `{moment:…}` or `{date:…}` ("4 Nov"). Never a time formatted in jq.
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
         * the subtitle of the step
         */
        subTitle?: string
        /**
         * the values for the placeholders of the message `subTitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `subTitleKey`; if the message needs a value that is not here, `subTitle` is shown.
         */
        subTitleParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `subTitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `subTitle` is shown, so keep writing it.
         */
        subTitleKey?: string
        /**
         * the status of this step
         */
        status?: 'wait' | 'process' | 'finish' | 'error'
        /**
         * a time written after the step's description, in the viewer's time zone, with the full date on hover and focus: `Last heard` + `3 minutes ago`. The browser writes it, so it stays true while the page is open; never a time formatted in jq (it is in UTC, and snowplow caches the rendered text with `now` frozen). With no description it stands alone.
         */
        time?: {
          /**
           * the instant, an ISO 8601 timestamp (`2026-11-04T10:10:27Z`). One that does not parse is written as it is.
           */
          value: string
          /**
           * how it reads: `ago` ("3 weeks ago", the default), `age` ("3 weeks"), `moment` ("4 Nov, 11:10") or `date` ("4 Nov").
           */
          format?: 'ago' | 'age' | 'moment' | 'date'
        }
        /**
         * a font awesome icon name for the step (eg: `fa-user`)
         */
        icon?: string
        /**
         * optional id of a widget to render inline below this step's description (e.g. an action button for the active step)
         */
        resourceRefId?: string
        /**
         * a link drawn under this step's description, to another page: on a finished step of a wizard, the way back to it (e.g. "Change blueprint" on step 1 of Create composition). An SPA navigation; the step itself stays unclickable.
         */
        link?: {
          /**
           * the link's text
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
           * the portal path the link opens, e.g. /compositions/new
           */
          navigateTo: string
        }
      }[]
      /**
       * the layout orientation of the steps (antd Steps `orientation`)
       */
      orientation?: 'horizontal' | 'vertical'
      /**
       * the size of the steps
       */
      size?: 'default' | 'small'
      /**
       * the status of the current step
       */
      status?: 'wait' | 'process' | 'finish' | 'error'
      /**
       * where the title is placed relative to the step icon (antd Steps `titlePlacement`)
       */
      titlePlacement?: 'horizontal' | 'vertical'
      /**
       * the visual type of the steps
       */
      type?: 'default' | 'navigation' | 'inline'
      /**
       * Krateo's own look, not an antd prop. `bars`: the steps as columns in one panel, each under a bar coloured by its state (done, current, still to come), with a `Step N` eyebrow (`eyebrow` when set) marked ✓ when done. The wizard header of Create composition. Unset, antd's Steps renders and `orientation`, `size`, `titlePlacement`, `type` and `icon` apply; with `bars` they do not.
       */
      variant?: 'bars'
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
