export interface Row {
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
       * vertical alignment of items in the row (antd Row `align`). Default is 'stretch' (columns fill the row height so sibling cards stay equal-height when one wraps); set 'top'/'middle'/'bottom' to opt out
       */
      alignment?: 'top' | 'middle' | 'bottom' | 'stretch'
      /**
       * true: the widget is not drawn at all, with no frame and no gap, and the widgets it lists are not requested. Computed by the page from the data the widget itself reads (`widgetDataTemplate`), so a page can list the widget and have it say that it has nothing to show. In a Row its column is taken out of the layout too. Unset or false: drawn as before
       */
      hidden?: boolean
      /**
       * the items of the row
       */
      items: {
        /**
         * Handle of the child to render here, matching an `id` in spec.resourcesRefs.
         */
        resourceRefId: string
        /**
         * the number of cells that the item will occupy, from 0 (not displayed) to 24 (occupies all space)
         */
        size?: number
        /**
         * the span of the item in windows below 576px, in place of `size`. Like every breakpoint field it holds only in its own band: at the widths above it the item takes `size` again (or the next breakpoint field that is set).
         */
        xs?: number
        /**
         * the span of the item in windows from 576px to 767px, in place of `size`; only in that band (see `xs`).
         */
        sm?: number
        /**
         * the span of the item in windows from 768px to 991px, in place of `size`; only in that band (see `xs`).
         */
        md?: number
        /**
         * the span of the item in windows from 992px to 1199px, in place of `size`; only in that band (see `xs`).
         */
        lg?: number
        /**
         * the span of the item in windows from 1200px to 1599px, in place of `size`; only in that band (see `xs`).
         */
        xl?: number
        /**
         * the span of the item in windows from 1600px up, in place of `size`; only in that band (see `xs`).
         */
        xxl?: number
        /**
         * Krateo-only: horizontal alignment of the widget inside its cell (no antd Col equivalent; applied via flex justify-content). Default is 'left'
         */
        alignment?: 'center' | 'left' | 'right'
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
