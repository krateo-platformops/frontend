export interface Descriptions {
  /**
   * Widget API version.
   */
  version: string
  /**
   * Descriptions displays multiple read-only label/value pairs in a definition list (antd Descriptions)
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * The properties Descriptions renders. Where Descriptions wraps an antd component these are antd's own prop names, so antd's documentation for that component describes them.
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
       * whether to render cell borders (antd Descriptions `bordered`)
       */
      bordered?: boolean
      /**
       * `variant: form` only: where a field's label sits. above (default): over its value, on the connector rail. inline: on the value's own row, the labels one aligned column (as wide as the widest) and the values the next, quiet (muted label at body weight, no rail, no shaded cell). Used with one column (`column` 1 or absent); with more, the label stays above. It is also above where the container is too narrow for it: inline holds while the label column (the widest label's own width, at most 40% of the container) plus a value of at least 160px fit, so a 376px column goes inline for short labels.
       */
      labelLayout?: 'above' | 'inline'
      /**
       * true draws the labels as a column of their own and the values as another, every label starting at the same place and every value starting beside the widest label (antd Descriptions' own cell layout, `bordered`, without its frame): a two-column label/value list. Unset or false: each label sits directly before its own value, as it always did. With `column` above 1 the label/value pairs repeat across the row, each pair in its own two columns. Ignored with `variant: form` (which stacks the label over the value) and when `bordered` is set (the frame already aligns them).
       */
      labelColumn?: boolean
      /**
       * the most label/value pairs per row (antd Descriptions `column`). The widget uses fewer when its own container is narrow (a phone, a card, a drawer), down to one, so a value is never squeezed into a column of a few letters; in a wide container it has exactly `column`. With `variant: form`, one column keeps the connector rail; two or more make each section a grid of fields, label above value, without the rail.
       */
      column?: number
      /**
       * the label/value pairs to display
       */
      items: {
        /**
         * with `lines`: how many lines show before the rest folds behind a text link, "and N more", that opens them in place and then reads "Show fewer". Absent: every line shows. A list of exactly this many lines does not fold.
         */
        foldAfter?: number
        /**
         * when `value` is an ISO (RFC3339) time, how it is written, in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old ("7 weeks"), `ago` how long ago, in a sentence ("52 minutes ago"), `moment` a point in time ("4 Nov, 11:10"; "10 Sep 2025, 09:30" in another year), `date` the day alone ("4 Nov"). Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. Absent: the value is shown as it came.
         */
        format?: 'age' | 'ago' | 'moment' | 'date'
        /**
         * makes the value a link: a page of this app (`/blueprints/ns/name`) opens through the router in the same tab; anything else opens in a new tab
         */
        href?: string
        /**
         * the label of the item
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
         * the value as tags, one antd Tag per string, in the order given, wrapping onto more lines where the cell is narrow (a list of names, labels or capabilities). Replaces `value` when present, and is shown before `lines`. Each is plain text, data and not translated: never HTML or markdown, apart from a time token. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov").
         *
         * @minItems 1
         */
        tags?: [string, ...string[]]
        /**
         * with `tags`: the i18n message keys for the tags, in the same order: `tagKeys[0]` names the catalog message for `tags[0]`, and so on. Where the catalog has an entry for a key the page shows that text in the viewer's language; for a position with no key, an empty key, or a key with no entry, the text in `tags` at that position is shown, so keep writing `tags`, which also decides how many tags there are: a key past the last tag is ignored. Each key is `<area>.<widget>.<field>`.
         *
         * @minItems 1
         */
        tagKeys?: [string, ...string[]]
        /**
         * with `tags`: the colour of every tag, a KRATEO PALETTE name (gray, red, orange, green, blue, primary…), resolved for the light or dark mode. Absent: the tags are neutral.
         */
        tagColor?: string
        /**
         * the value as a list of lines, one list item each, in the order given. Replaces `value` when present. Each line is plain text: never HTML or markdown, and `{...}` is shown as written.
         *
         * @minItems 1
         */
        lines?: [
          {
            /**
             * the line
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
             * secondary text under this line
             */
            note?: string
            /**
             * the i18n message key for `note`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `note` is shown, so keep writing it.
             */
            noteKey?: string
            /**
             * the values for the placeholders of the message `noteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noteKey`; if the message needs a value that is not here, `note` is shown.
             */
            noteParams?: {
              [k: string]: number | string
            }
          },
          ...{
            /**
             * the line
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
             * secondary text under this line
             */
            note?: string
            /**
             * the i18n message key for `note`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `note` is shown, so keep writing it.
             */
            noteKey?: string
            /**
             * the values for the placeholders of the message `noteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noteKey`; if the message needs a value that is not here, `note` is shown.
             */
            noteParams?: {
              [k: string]: number | string
            }
          }[]
        ]
        /**
         * secondary (muted) text under the whole value of the item
         */
        note?: string
        /**
         * the i18n message key for `note`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `note` is shown, so keep writing it.
         */
        noteKey?: string
        /**
         * the values for the placeholders of the message `noteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noteKey`; if the message needs a value that is not here, `note` is shown.
         */
        noteParams?: {
          [k: string]: number | string
        }
        /**
         * (variant:form only) the section this property is grouped under — e.g. a nested object's top-level key; empty/absent = the ungrouped top section
         */
        section?: string
        /**
         * the values for the placeholders of the message `sectionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `sectionKey`; if the message needs a value that is not here, `section` is shown.
         */
        sectionParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `section`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `section` is shown, so keep writing it.
         */
        sectionKey?: string
        /**
         * how many columns this item spans (antd Descriptions item `span`)
         */
        span?: number
        /**
         * `variant: form` only: how the value is set. `code`, when absent: the monospace the form variant draws every value in (a name, an id, a path). `text`: the plain body font, wrapping at spaces, for a value that is a sentence (a check's result, "Upgrades are blocked until the controller runs"). The default variant draws every value in the body font already, so it ignores this.
         */
        valueStyle?: 'code' | 'text'
        /**
         * the value of the item (rendered as the antd Descriptions item children). Required unless `lines` is given. For a value a RESTAction builds that has words in it ("Fires when …", "Opens incidents: Yes"), write the English sentence here and name its catalog message in `valueKey`, with `valueParams` for its placeholders: the viewer reads it in their language and this literal is the fallback. `valueKey` is read only beside a `value` that is a string.
         */
        value?: string
        /**
         * the i18n message key for `value`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `value` is shown, so keep writing it.
         */
        valueKey?: string
        /**
         * the values for the placeholders of the message `valueKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `valueKey`; if the message needs a value that is not here, `value` is shown.
         */
        valueParams?: {
          [k: string]: number | string
        }
      }[]
      /**
       * the size of the description list
       */
      size?: 'default' | 'middle' | 'small'
      /**
       * the title displayed above the description list
       */
      title?: string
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
       * rendering style. 'default' = antd Descriptions definition list; 'form' = read-only mirror of the create Form's property layout — each item a connector-rail field (bold label above a mono value), grouped into sections by the item's `section` (nested objects each become a labelled section)
       */
      variant?: 'default' | 'form'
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
