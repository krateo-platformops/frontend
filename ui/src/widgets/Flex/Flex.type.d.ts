export interface Flex {
  /**
   * widget version
   */
  version: string
  /**
   * name of the k8s Custom Resource
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * the data that will be passed to the widget on the frontend
     */
    widgetData: {
      /**
       * with `hideWhenEmpty`: the `resourceRefId`s of `items` that decide. The widget is not drawn when every one of THESE has nothing to show; the other entries, such as a heading, do not count, and nothing is drawn, not even a skeleton, until one of the deciding entries has something to show. Unset: every entry decides
       */
      hideWhenEmptyDecidedBy?: string[]
      /**
       * true: when every entry of `items` has nothing to show, the widget is not drawn at all, with no frame and no gap. An entry has nothing to show when it is hidden (`hidden`), denied, or a widget that took itself away (`hideWhenEmpty`). An entry whose own answer is not there yet is not empty: the widget is drawn with that entry's skeleton, so a page is never blank while it loads. Once the widget has decided, the last decision stays while a new read is under way, so it does not jump back and forth. An entry whose read failed or was refused is not empty (it shows its own line), so the widget stays. Only `items` count, not the header, the cover or the extra widget. In a Row its column is taken out of the layout too. Unset or false: drawn as before
       */
      hideWhenEmpty?: boolean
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
       * antd Flex vertical (column direction)
       */
      vertical?: boolean
      /**
       * antd Flex justify (CSS justify-content)
       */
      justify?: 'flex-start' | 'flex-end' | 'center' | 'space-between' | 'space-around' | 'space-evenly'
      /**
       * antd Flex align (CSS align-items)
       */
      align?: 'flex-start' | 'flex-end' | 'center' | 'stretch' | 'baseline'
      /**
       * antd Flex gap: a SizeType preset string (small/middle/large) or a numeric pixel value
       */
      gap?: string | number
      /**
       * antd Flex wrap
       */
      wrap?: boolean
      /**
       * ARIA role of the Flex element (antd Flex renders a div and passes it through). `search` makes a filter bar a search landmark, `region` a named section, `group` and `toolbar` a set of related controls, and `status` a polite live region, for a result count that should be announced when it changes. Absent, the Flex has no role.
       */
      role?: 'group' | 'region' | 'search' | 'status' | 'toolbar'
      /**
       * accessible name of the Flex element (`aria-label`), e.g. "Filter incidents". A `search` or `region` landmark needs one to be told apart from the page's others.
       */
      ariaLabel?: string
      /**
       * the values for the placeholders of the message `ariaLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `ariaLabelKey`; if the message needs a value that is not here, `ariaLabel` is shown.
       */
      ariaLabelParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `ariaLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `ariaLabel` is shown, so keep writing it.
       */
      ariaLabelKey?: string
      /**
       * address parameters this Flex puts in the address when the page is opened without them, once per browser session: a person's own default Namespace (`projects`), say, filled from their saved settings by a widgetDataTemplate. A parameter the address already carries is left alone, and so is one the person has since cleared: the default applies on the first landing of the session only, never again after a change they made. Meant for the Flex that is a page's root.
       */
      queryDefaults?: {
        /**
         * the address parameter, as the page's widgets read it (`projects`)
         */
        name: string
        /**
         * the value to put there, comma-joined for a list (`team-a,team-b`). Empty: nothing is applied.
         */
        value: string
      }[]
      /**
       * true: the widget is not drawn at all, with no frame and no gap, and the widgets it lists are not requested. Computed by the page from the data the widget itself reads (`widgetDataTemplate`), so a page can list the widget and have it say that it has nothing to show. In a Row its column is taken out of the layout too. Unset or false: drawn as before
       */
      hidden?: boolean
      /**
       * the child widgets rendered inside the Flex
       */
      items: {
        /**
         * Handle of the child to render here, matching an `id` in spec.resourcesRefs.
         */
        resourceRefId: string
        /**
         * request extras for the child of this entry and for every widget under it: an object whose KEYS are the extras names they read and whose VALUES are the text each takes, as written. Fill it from this Flex's own data with a `widgetDataTemplate` entry for `items`, e.g. the revision of the object this Flex follows live: when it changes, the child is read again (its loading state is shown, never the earlier answer), also when the child itself can't be followed live. They go into each request (`?extras=`) at the TOP LEVEL of the widget's template data, as a drawer's `extrasValues` do, and win over the page's query and route extras and over the extras of a drawer this Flex is in. REQUIRED on the chart side: every widget under this entry declares these keys in its `spec.keyExtras`; an undeclared key isn't read, and it takes the widget's stored answer and live refresh away. A value that is not text, or is empty, is left out; at most 16 keys are kept, each cut at 512 characters. Unset: the child is read as before
         */
        extras?: {
          /**
           * the value of this extra
           */
          [k: string]: string
        }
        /**
         * An ISO (RFC 3339) time. The child is shown from this instant on and not before, judged by the browser's clock, so it changes with the page open and is right however long the page was cached. Set both showFrom and showUntil for a window. A value that does not parse is ignored (the child stays).
         */
        showFrom?: string
        /**
         * An ISO (RFC 3339) time. The child is shown until this instant and not after, judged by the browser's clock, so it changes with the page open and is right however long the page was cached. A value that does not parse is ignored (the child stays).
         */
        showUntil?: string
        /**
         * false: until this item's own answer is there, nothing is drawn for it (no skeleton). For an item that is usually hidden (`hidden`), so it does not flash a placeholder and vanish. It says how to wait, `hidden` says whether to draw: a failed read is still shown. Unset or true: the skeleton is shown while waiting
         */
        skeleton?: boolean
      }[]
    }
    /**
     * The resources this widget references by id. Each entry is resolved server-side and its endpoint handed to the widget; entries the caller may not read are removed before the widget renders, so a denied reference reads as absence rather than as an error.
     */
    resourcesRefs: {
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
