export interface LineChart {
  /**
   * Widget API version.
   */
  version: string
  /**
   * LineChart wraps the @ant-design/charts Line component (AntV G2). It mirrors that library's data + field-mapping API: pass a flat `data` array and map fields to positions/color.
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * @ant-design/charts Line config (AntV G2)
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
       * chart data records (G2 `data`)
       */
      data: {
        [k: string]: unknown
      }[]
      /**
       * field mapped to the x position (G2 `xField`)
       */
      xField: string
      /**
       * field mapped to the y position (G2 `yField`)
       */
      yField: string
      /**
       * field mapped to color / series (G2 `colorField`)
       */
      colorField?: string
      /**
       * line shape, e.g. 'smooth' or 'line' (G2 `shapeField`)
       */
      shapeField?: string
      /**
       * stack the series (G2 `stack`)
       */
      stack?: boolean
      /**
       * render a gradient area fill under the line (G2 `area`); defaults to false
       */
      area?: boolean
      /**
       * show the legend; false hides it (G2 `legend`)
       */
      legend?: boolean
      /**
       * chart title (G2 `title`)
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
       * fixed height in px (G2 `height`); omit to autofit
       */
      height?: number
      /**
       * how the y value reads in the tooltip: a template in which `{value}` is the number, e.g. `{value} ms` or `{value} %`. Absent, the bare number.
       */
      valueFormat?: string
      /**
       * extra rows on the tooltip of a point, each read from a field of that point's own row (a RESTAction can send a sentence per point, e.g. the interval a p95 falls in and how many calls it is of). A point whose field is absent or null shows no such row, and a slot with no data (`slotField` missing) shows none at all. With several series (`colorField`) each row is named after its series.
       */
      tooltipFields?: {
        /**
         * the row field to show
         */
        field: string
        /**
         * the row's name in the tooltip, e.g. `Interval`; absent, the row carries only the series name (or nothing) and the value
         */
        label?: string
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
         * optional: the name of a field of each point's row that holds a catalog message KEY for this row's value, so a sentence the data builds (an interval, a count of calls) reads in the viewer's language. A point whose field is empty, or whose key the catalog does not know, shows the plain value of `field`, so keep sending it.
         */
        valueKeyField?: string
        /**
         * optional, with `valueKeyField`: the name of a field of each point's row holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3412}`.
         */
        valueParamsField?: string
        /**
         * a template in which `{value}` is the field's value, e.g. `{value} calls`. Absent, the value as it is.
         */
        format?: string
      }[]
      /**
       * G2 annotation marks passed through (e.g. a peak `point` marker + a dashed `lineX` "now" line); usually computed server-side via a widgetDataTemplate Text inside it follows the viewer's language: a `titleKey`, `textKey` or `labelKey` beside the `title`, `text` or `label` it names is a catalog key, shown instead of the literal when the catalog has an entry (the literal stays as the fallback).
       */
      annotations?: {
        [k: string]: unknown
      }[]
      /**
       * render a default circle marker at each data point (G2 composed `point` mark). Improves legibility of sparse series.
       */
      point?: boolean
      /**
       * G2 per-channel scale config (G2 `scale`), e.g. {"y":{"zero":true,"nice":true,"domainMin":0,"domainMax":3,"tickCount":4}}. domainMax is the top of the axis as written: a value above it is drawn past the top of the plot, so set it from the data (at or above the largest value), e.g. in the widgetDataTemplate.
       */
      scale?: {
        [k: string]: unknown
      }
      /**
       * G2 per-channel axis config (G2 `axis`), e.g. {"x":{"tickCount":6},"y":{"tickCount":4}} Text inside it follows the viewer's language: a `titleKey`, `textKey` or `labelKey` beside the `title`, `text` or `label` it names is a catalog key, shown instead of the literal when the catalog has an entry (the literal stays as the fallback).
       */
      axis?: {
        [k: string]: unknown
      }
      /**
       * When set, `xField` values are UNIX epoch SECONDS and the x axis is TIME: points are placed by their moment, and ticks are labelled in the VIEWER's time zone, as all text is: 'hour' -> 'HH:MM', with the day ('24 Nov'; '31 Dec 2025' in another year) where it changes; 'day' -> the day. The tooltip gives the point's full date with the zone ('Tue 24 November 2026, 08:00:00 (UTC+1)'). Use this instead of server-side strftime, which is UTC and repeats across days. Annotations sharing `xField` are placed identically, so peak/now marks stay aligned.
       */
      xTimeUnit?: 'hour' | 'day'
      /**
       * the text shown for each series (the `colorField` values), in the viewer's language: in the legend and as the series name in the tooltip. A series with no entry is shown as the data names it. The data and `colorMap` keep the raw value.
       */
      legendLabels?: {
        /**
         * the `colorField` value this entry words, as the data carries it
         */
        value: string
        /**
         * the text shown for it
         */
        label: string
        /**
         * the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it.
         */
        labelKey?: string
        /**
         * the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown.
         */
        labelParams?: {
          [k: string]: number | string
        }
      }[]
      /**
       * the text shown for each x category, in the viewer's language: on the axis ticks and as the tooltip title. An x value with no entry is shown as the chart formats it. The data keeps the raw value.
       */
      xLabels?: {
        /**
         * the data's own value this entry words
         */
        value: string
        /**
         * the text shown for it
         */
        label: string
        /**
         * the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it.
         */
        labelKey?: string
        /**
         * the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown.
         */
        labelParams?: {
          [k: string]: number | string
        }
      }[]
      /**
       * the mark of the slot still filling (`slotField` = partial), in the viewer's language: written after its tooltip value and in the legend under the chart. Omit it for "so far".
       */
      partialLabel?: string
      /**
       * the i18n message key for `partialLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `partialLabel` is shown, so keep writing it.
       */
      partialLabelKey?: string
      /**
       * the values for the placeholders of the message `partialLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `partialLabelKey`; if the message needs a value that is not here, `partialLabel` is shown.
       */
      partialLabelParams?: {
        [k: string]: number | string
      }
      /**
       * the mark of a slot with no data (`slotField` = missing), in the viewer's language: named in the legend under the chart and as the start of the band's tooltip title. Omit it for "No data".
       */
      missingLabel?: string
      /**
       * the i18n message key for `missingLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `missingLabel` is shown, so keep writing it.
       */
      missingLabelKey?: string
      /**
       * the values for the placeholders of the message `missingLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `missingLabelKey`; if the message needs a value that is not here, `missingLabel` is shown.
       */
      missingLabelParams?: {
        [k: string]: number | string
      }
      /**
       * The row field that says a slot is not a whole measurement: `partial` for the slot still filling (the one that holds now), `missing` for a slot where nothing was recorded (send its value as null, never 0). Any other value, or none, is a whole slot. A slot with no data breaks the line over a hatched band (the legend names it 'no data', the plot carries no word), whose hover reads 'No data · 25 Nov, 09:50 to 10:20'; the slot still filling ends the line with a dashed segment and a hollow point (the legend names it 'so far'), and its hover value ends 'so far'. A legend entry 'so far' or 'no data' is added under the chart only when such a slot is drawn. With several series a band is drawn only where every series has no data; one series without a value breaks only its own line. Meant for a time axis (`xTimeUnit`), where the band's hover names its times in the viewer's zone.
       */
      slotField?: string
      /**
       * map each colorField category to a Krateo palette colour name (e.g. {"Created":"cyan"}); sets the G2 color scale domain/range so the line + points render in the brand colour, not G2's default blue palette
       */
      colorMap?: {
        [k: string]: string
      }
      /**
       * live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget.
       */
      watch?: {
        /**
         * group/version, e.g. composition.krateo.io/v1alpha1
         */
        apiVersion: string
        /**
         * e.g. DemoClaim
         */
        kind: string
        /**
         * scope to a namespace; omit to match any
         */
        namespace?: string
        /**
         * a specific object; omit to match any object of this kind ("GVR-level")
         */
        name?: string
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
