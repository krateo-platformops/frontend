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
       * the resource plurals this container may hold as children. Typed loosely on purpose — the per-widget enums drifted and enforced nothing; containment is checked by the chart lint (design rule X5) against the real widget registry.
       */
      allowedResources?: string[]
      /**
       * the index of the current step (0-based)
       */
      current?: number
      /**
       * the step to show as current (0-based) while a Form on the same page shows its Review step (`reviewBeforeSubmit`). Not an antd prop: a wizard's header and its Form are separate widgets, and this is how the header follows the review. Unset, `current` never changes.
       */
      reviewCurrent?: number
      /**
       * the steps to display
       */
      items: {
        /**
         * the title of the step
         */
        title: string
        /**
         * the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it.
         */
        titleKey?: string
        /**
         * a short eyebrow label shown ABOVE the title (e.g. `Step 1`) — rendered mono/uppercase
         */
        eyebrow?: string
        /**
         * the i18n message key for `eyebrow`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `eyebrow` is shown, so keep writing it.
         */
        eyebrowKey?: string
        /**
         * the description of the step
         */
        description?: string
        /**
         * the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it.
         */
        descriptionKey?: string
        /**
         * the subtitle of the step
         */
        subTitle?: string
        /**
         * the i18n message key for `subTitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `subTitle` is shown, so keep writing it.
         */
        subTitleKey?: string
        /**
         * the status of this step
         */
        status?: 'wait' | 'process' | 'finish' | 'error'
        /**
         * a font awesome icon name for the step (eg: `fa-user`)
         */
        icon?: string
        /**
         * optional id of a widget to render inline below this step's description (e.g. an action button for the active step)
         */
        resourceRefId?: string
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
