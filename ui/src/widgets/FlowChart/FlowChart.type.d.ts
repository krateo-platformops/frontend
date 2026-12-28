export interface FlowChart {
  /**
   * Widget API version.
   */
  version: string
  /**
   * FlowChart represents a Kubernetes composition as a directed graph. Each node represents a resource, and edges indicate parent-child relationships
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * The properties FlowChart renders. Where FlowChart wraps an antd component these are antd's own prop names, so antd's documentation for that component describes them.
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
       * list of kubernetes resources and their relationships to render as nodes in the flow chart
       */
      data: {
        /**
         * optional date value to be shown in the node, formatted as ISO 8601 string
         */
        date?: string
        /**
         * architecture variant: the one line under the name, such as the readiness field and its value, a count, or what the node waits for
         */
        detail?: string
        /**
         * the values for the placeholders of the message `detailKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `detailKey`; if the message needs a value that is not here, `detail` is shown.
         */
        detailParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `detail`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `detail` is shown, so keep writing it.
         */
        detailKey?: string
        /**
         * architecture variant: the one marker a node carries, and only when something needs attention
         */
        exception?: {
          /**
           * the Kubernetes condition that is not true
           */
          label: 'NotReady' | 'NotSynced'
          /**
           * the condition's reason
           */
          reason?: string
          /**
           * the condition's message
           */
          message?: string
        }
        /**
         * custom icon displayed for the resource node
         */
        icon?: {
          /**
           * FontAwesome icon class name (e.g. 'fa-check')
           */
          name?: string
          /**
           * the icon's background: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode
           */
          color?:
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
           * optional tooltip message displayed on hover
           */
          message?: string
          /**
           * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
           */
          messageParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
           */
          messageKey?: string
        }
        /**
         * custom status icon displayed alongside resource info
         */
        statusIcon?: {
          /**
           * FontAwesome icon class name representing status
           */
          name?: string
          /**
           * the status icon's background: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode
           */
          color?:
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
           * optional tooltip message describing the status
           */
          message?: string
          /**
           * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
           */
          messageParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
           */
          messageKey?: string
        }
        /**
         * kubernetes resource type (e.g. Deployment, Service)
         */
        kind: string
        /**
         * name of the resource
         */
        name: string
        /**
         * architecture variant: every object this node stands for, by its FULL name. The node's `name` is a DISPLAY string (the composition's own prefix elided, a range written first … last), so before this field the full name existed nowhere the browser could reach and the hover tooltip could only repeat the short form. Presentation belongs to the renderer: this carries the data. Absent on a chart rendered before portal 1.8.74, where `name` is all there is.
         */
        names?: string[]
        /**
         * namespace in which the resource is defined
         */
        namespace?: string
        /**
         * list of parent resources used to define graph relationships
         */
        parentRefs?: {
          /**
           * optional date value to be shown in the node, formatted as ISO 8601 string
           */
          date?: string
          /**
           * custom icon for the parent resource
           */
          icon?: {
            /**
             * FontAwesome icon class name
             */
            name?: string
            /**
             * the icon's background: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode
             */
            color?:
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
             * optional tooltip message
             */
            message?: string
            /**
             * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
             */
            messageParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
             */
            messageKey?: string
          }
          /**
           * custom status icon for the parent resource
           */
          statusIcon?: {
            /**
             * FontAwesome icon class name
             */
            name?: string
            /**
             * the status icon's background: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode
             */
            color?:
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
             * optional tooltip message
             */
            message?: string
            /**
             * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
             */
            messageParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
             */
            messageKey?: string
          }
          /**
           * true when this relationship is inferred rather than declared by the resource itself (a name or label match, not an owner reference): the edge from this parent is drawn dashed, and a legend entry, "inferred reference", says what the dashed line means. Absent or false: a solid edge, as before. In the architecture variant an edge into a withheld node is dashed too, and a dependency that is both is drawn once.
           */
          inferred?: boolean
          /**
           * resource type of the parent
           */
          kind?: string
          /**
           * name of the parent resource
           */
          name?: string
          /**
           * namespace of the parent resource
           */
          namespace?: string
          /**
           * nested parent references for recursive relationships
           */
          parentRefs?: {
            [k: string]: unknown
          }[]
          /**
           * internal version string of the parent resource
           */
          resourceVersion?: string
          /**
           * unique identifier of the parent resource
           */
          uid?: string
          /**
           * api version of the parent resource
           */
          version?: string
          [k: string]: unknown
        }[]
        /**
         * internal version string of the resource
         */
        resourceVersion?: string
        /**
         * architecture variant: where this resource is in the composition's sequence
         */
        state?: 'done' | 'waiting' | 'withheld' | 'unreadable' | 'unavailable' | 'unknown'
        /**
         * unique identifier of the resource
         */
        uid: string
        /**
         * api version of the resource
         */
        version?: string
      }[]
      /**
       * architecture variant: which way the graph runs. LR, when absent: one column per rank, left to right. TB: one row per rank, top to bottom, for a box narrower than the chain is long; the drawing is then as wide as its broadest row. The resource variant ignores it.
       */
      direction?: 'LR' | 'TB'
      /**
       * architecture variant: the card size. regular, when absent: 240x84, with the kind, the name and the detail line. compact: 180x56, with the name on up to two lines and then cut with an ellipsis (the full name and the kind in its tooltip), the detail line, and an exception drawn as the dot alone; closer gaps between cards. The resource variant ignores it.
       */
      density?: 'regular' | 'compact'
      /**
       * resource: one node per live object, the original card. architecture: one node per resource a chart declares, drawn in the state the composition is in
       */
      variant?: 'resource' | 'architecture'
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
