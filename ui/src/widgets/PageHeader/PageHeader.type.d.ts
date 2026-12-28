export interface PageHeader {
  /**
   * widget version
   */
  version?: string
  /**
   * name of the k8s Custom Resource
   */
  kind?: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec?: {
    /**
     * the data that will be passed to the widget on the frontend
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
       * the page title (H1). The one required field — a page header without a title is not a page header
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
       * an optional count rendered in brackets beside the title, on the title's own type step (e.g. '(397)'). Use for 'how many of these are there', never for a status
       */
      counter?: number
      /**
       * the noun the counter counts, rendered inside the same brackets (e.g. '23 blueprints'). Use it when WHAT is being counted changes — a bare '(23)' beside a filtered catalog does not say 23 of what
       */
      counterLabel?: string
      /**
       * the values for the placeholders of the message `counterLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `counterLabelKey`; if the message needs a value that is not here, `counterLabel` is shown.
       */
      counterLabelParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `counterLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `counterLabel` is shown, so keep writing it.
       */
      counterLabelKey?: string
      /**
       * one line of supporting context below the title. Must NOT restate the title — say it once per page. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), e.g. "Composition · ns · created {ago:2026-11-04T10:10:27Z}". Never an age computed in jq: snowplow caches the rendered text with `now` frozen.
       */
      subtitle?: string
      /**
       * the values for the placeholders of the message `subtitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `subtitleKey`; if the message needs a value that is not here, `subtitle` is shown.
       */
      subtitleParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `subtitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `subtitle` is shown, so keep writing it.
       */
      subtitleKey?: string
      /**
       * links drawn inside the subtitle text, where it names them. Each entry's `token` is a placeholder written in the subtitle as `{<token>}` (e.g. "Composition · {namespace} · created 3 weeks ago"); the page writes the link there, in the subtitle's own line. With `subtitleKey`, pass the placeholder through as a param so the catalog message can place it: `subtitleParams: {"namespace": "{namespace}"}`. A placeholder with no entry is left as written; an entry whose placeholder is not in the text is not drawn.
       */
      subtitleLinks?: {
        /**
         * the placeholder name used in the subtitle as `{<token>}`; letters, digits, `-` and `_`.
         */
        token: string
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
         * where the link goes: a path of this portal (`/compositions?namespace=acme`) opens in the same tab through the router; anything else opens in a new tab.
         */
        href: string
      }[]
      /**
       * where `tags` are drawn. title (default): on the title line, beside the title. below: on a row of their own under the subtitle (under the title when there is none), left-aligned with the text. `note` stays on the title line.
       */
      tagsPlacement?: 'title' | 'below'
      /**
       * status pills on the title line, vertically centred with it
       */
      tags?: {
        /**
         * the pill text. Required: a colour with no label carries meaning by colour alone, which a screen reader and a colourblind reader both miss. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"); it works in a message's parameter too (`{"when": "{date:2026-12-12}"}`). Never a time formatted in jq: it is in UTC, and an age is frozen in snowplow's cache.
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
         * where THIS pill is drawn: title (on the title line, beside the title), belowTitle (on a line of its own under the title) or belowSubtitle (on a row under the subtitle). Omitted, the header's `tagsPlacement` decides (title, or belowSubtitle for `below`). Pills with the same place share one row, in order.
         */
        placement?: 'title' | 'belowTitle' | 'belowSubtitle'
        /**
         * a palette colour NAME (resolved through the shared palette, never an antd preset or a hex)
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
      }[]
      /**
       * a quiet line of muted text after the pills on the title line, e.g. "about the previous version · updating": what the pills say is true but about to change. Absent or empty text, nothing is drawn
       */
      note?: {
        /**
         * the note, in plain words; an empty string draws nothing
         */
        text: string
        /**
         * the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown.
         */
        textParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it.
         */
        textKey?: string
        /**
         * the longer explanation shown on hover and focus
         */
        tooltip?: string
        /**
         * the values for the placeholders of the message `tooltipKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tooltipKey`; if the message needs a value that is not here, `tooltip` is shown.
         */
        tooltipParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `tooltip`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tooltip` is shown, so keep writing it.
         */
        tooltipKey?: string
      }
      /**
       * something on this page is in progress (an analysis, a check): one line under the title saying since when, with the time waited ticking in the browser while `live` is true ("Re-analysis since 21 Nov, 12:54 · 12 minutes"). No ETA. The page itself updates when the state changes; this line only keeps the wait visible. null means no progress line: a RESTAction that has nothing in progress sends null, because a widgetDataTemplate cannot leave the path unset (snowplow writes "" for no output) and the CRD must admit what it then writes.
       */
      progress?: {
        /**
         * what is happening, as the lead-in to the time, e.g. "Re-analysis since" or "Resolved at"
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
         * RFC 3339 timestamp it started (or settled); shown as a moment in the viewer's time zone ("21 Nov, 12:54"), the full date on hover
         */
        since: string
        /**
         * still running: show the time waited (an age, "12 minutes"), ticking, and a live mark. False or absent: a settled time only, nothing ticks
         */
        live?: boolean
        /**
         * one muted line under it while live, e.g. "Usually 2–3 min; longer when the model is rate-limited."
         */
        hint?: string
        /**
         * the values for the placeholders of the message `hintKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `hintKey`; if the message needs a value that is not here, `hint` is shown.
         */
        hintParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `hint`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `hint` is shown, so keep writing it.
         */
        hintKey?: string
      } | null
      /**
       * the list of resources that are allowed to be children of this widget or referenced by it
       */
      allowedResources?: string[]
      /**
       * the page's actions, rendered on ONE row on the right edge, vertically centred on the title and subtitle together (level with the title when there is no subtitle); never stacked (design rule P26). At most one should be `type: primary`
       */
      items?: {
        /**
         * Handle of the child to render here, matching an `id` in spec.resourcesRefs.
         */
        resourceRefId: string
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
    [k: string]: unknown
  }
}
