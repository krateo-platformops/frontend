export interface Menu {
  /**
   * Widget API version.
   */
  version: string
  /**
   * antd Menu — navigation. `items` are inline nav entries: a `label`+`path` makes a visible sidebar entry and a route; a label-less item is a route-only (hidden) route. Content resolves by resourceRefId or the flexes/page-<slug> convention.
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * The properties Menu renders. Where Menu wraps an antd component these are antd's own prop names, so antd's documentation for that component describes them.
     */
    widgetData: {
      /**
       * antd Menu mode (default inline)
       */
      mode?: 'vertical' | 'horizontal' | 'inline'
      /**
       * antd Menu theme
       */
      theme?: 'light' | 'dark'
      /**
       * the list of resources that are allowed to be children of this widget or referenced by it
       */
      allowedResources: string[]
      /**
       * navigation entries (inline nav data); each references its content widget by resourceRefId or resolves via the path → flexes/page-<slug> convention. A label-less item registers a route with no sidebar entry.
       */
      items: {
        /**
         * route path; '{param}' segments become :param and reach the content widget via ?extras. A label-less item registers a route with NO sidebar entry (hidden — e.g. detail/create/search).
         */
        path?: string
        /**
         * menu entry label; omit for a route-only (hidden) item
         */
        label?: string
        /**
         * the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it.
         */
        labelKey?: string
        /**
         * FontAwesome icon name shown beside the label (e.g. 'fa-inbox')
         */
        icon?: string
        /**
         * sort weight for the entry
         */
        order?: number
        /**
         * id of the content widget (resolved via resourcesRefs, RBAC-aware). Optional — omit to use the path → flexes/page-<slug> convention.
         */
        resourceRefId?: string
        /**
         * convention page-slug override → content is flexes/page-<slug>; set this for templated paths to avoid list-vs-detail collisions.
         */
        page?: string
        /**
         * the namespace the page lives in, used when its address comes from the flexes/page-<slug> convention; omit for the portal's own namespace. A resourceRefId that resolved wins over it
         */
        namespace?: string
        /**
         * the page `/` opens, when it is allowed to the viewer (a page's krateo.io/nav-home). THE LANDING RULE, over this one resolved Menu: take the items that register a route (a `path`, and not `linkOnly`) in `order` (a stable sort, as the routes are registered), and call one ALLOWED when it has no resourceRefId, or its resourceRefId names a ref that is present in the resolved resourcesRefs (a ref snowplow answered `allowed: false` is dropped before the Menu sees it), or snowplow reported the ref failed (`failedRefs`: not checked, so not denied); and when no ref was checked or denied at all, every item is allowed. `/` opens the first allowed item with `home: true`; if there is none, the first allowed route item; if no route item is allowed, the first route item. Label-less (route-only) items count like any other route item. Several items with `home: true` are not an error: the first in order wins
         */
        home?: boolean
        /**
         * the entry is a link to a path another entry's route serves (a page's krateo.io/nav-link-only): it shows in the sidebar and registers no route. It has no page of its own, so no resourceRefId
         */
        linkOnly?: boolean
        /**
         * sidebar section the entry belongs to (a page's krateo.io/nav-group). Consecutive entries with the same group render under one heading with this name; an entry without one has no heading
         */
        group?: string
        /**
         * set to 'divider' to render a visual separator at this order position; no path or label needed
         */
        type?: 'divider'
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
