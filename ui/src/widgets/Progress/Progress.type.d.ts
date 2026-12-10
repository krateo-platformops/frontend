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
       * the completion percentage (0-100)
       */
      percent: number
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
       * optional primary readout rendered below the indicator, tinted in the strokeColor (e.g. a circle gauge's "Healthy · 100% converged" headline)
       */
      label?: string
      /**
       * the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it.
       */
      labelKey?: string
      /**
       * optional secondary readout (muted graphite) rendered under `label` (e.g. "all conditions True")
       */
      description?: string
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
         * extras for the child this entry resolves to. The values are LITERAL strings (no jq); use `resourcesRefsTemplate` to compute them per item. The child is read with these as its `?extras=`, over the extras it inherits from the enclosing subtree (on a shared key the item's value wins). REQUIRED on the chart side: the child widget must declare each key in its `spec.keyExtras`, otherwise its answer is not cached per value. The keys `slice`, `username`, `groups`, `displayName` and `tz` are refused (the item fails with a 400 naming the keys, never a value).
         */
        extras?: {
          [k: string]: string
        }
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
         * extras for the child this entry resolves to, so one widget repeated per item of an iterator can show its own slice of data (one tile and one chart per currency). Each VALUE is a jq template, evaluated once per iterator item like `name` and `namespace`. The child is read with these as its `?extras=`, over the extras it inherits from the enclosing subtree (on a shared key the item's value wins). REQUIRED on the chart side: the child widget must declare each key in its `spec.keyExtras`, otherwise its answer is not cached per value. The keys `slice`, `username`, `groups`, `displayName` and `tz` are refused (the item fails with a 400 naming the keys, never a value).
         */
        extras?: {
          [k: string]: string
        }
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
