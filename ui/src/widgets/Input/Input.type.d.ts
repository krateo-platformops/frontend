export interface Input {
  /**
   * Widget API version.
   */
  version: string
  /**
   * Input is a form-control widget wrapping Ant Design Input. It renders inside a Form widget's context and binds its value by `name`.
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * The properties Input renders. Where Input wraps an antd component these are antd's own prop names, so antd's documentation for that component describes them.
     */
    widgetData: {
      /**
       * form field key — antd Form.Item `name` (collected on submit)
       */
      name: string
      /**
       * antd Form.Item `label`
       */
      label?: string
      /**
       * the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it.
       */
      labelKey?: string
      /**
       * add a required validation rule to the field
       */
      required?: boolean
      /**
       * antd Form.Item `initialValue`
       */
      defaultValue?: string
      /**
       * antd Input `placeholder`
       */
      placeholder?: string
      /**
       * the i18n message key for `placeholder`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `placeholder` is shown, so keep writing it.
       */
      placeholderKey?: string
      /**
       * antd Input `type`
       */
      type?: 'text' | 'password' | 'email' | 'number' | 'tel' | 'url'
      /**
       * antd Input `size`
       */
      size?: 'small' | 'middle' | 'large'
      /**
       * antd Input `disabled`
       */
      disabled?: boolean
      /**
       * antd Input `allowClear`
       */
      allowClear?: boolean
      /**
       * antd Input `maxLength`
       */
      maxLength?: number
      /**
       * when set, the Input is a STANDALONE URL-query-bound SEARCH box (antd Input.Search), NOT a Form control: submitting (Enter / search button) writes ?<queryParam>= into the URL → extras, so a data source can filter server-side in its RESTAction jq (e.g. `.q`). Clearing removes the param.
       */
      queryParam?: string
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
