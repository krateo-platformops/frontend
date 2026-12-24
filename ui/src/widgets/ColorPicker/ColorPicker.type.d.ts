export interface ColorPicker {
  /**
   * ColorPicker is a form-control widget wrapping Ant Design ColorPicker. It renders inside a Form widget's context and binds its value by `name`, as a hex string (empty when no colour is set).
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, and any templated overrides applied to that data.
   */
  spec: {
    /**
     * Binds this widget to a RESTAction whose response feeds widgetDataTemplate expressions. Omit it for a widget whose data is entirely static.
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
       * form field key — antd Form.Item `name`
       */
      name: string
      /**
       * antd Form.Item `label`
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
       * add a required validation rule
       */
      required?: boolean
      /**
       * antd Form.Item `initialValue`: a hex colour such as #1668dc
       */
      defaultValue?: string
      /**
       * antd ColorPicker `allowClear`: lets the person remove the colour; the field then holds an empty string
       */
      allowClear?: boolean
      /**
       * the text written beside the swatch while no colour is set, for example "Default" when an empty field means the default. antd writes "Transparent" for no value, which is wrong for a field that is empty rather than clear; with no placeholder an empty field writes nothing. Not used once a colour is set.
       */
      placeholder?: string
      /**
       * the values for the placeholders of the message `placeholderKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `placeholderKey`; if the message needs a value that is not here, `placeholder` is shown.
       */
      placeholderParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `placeholder`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `placeholder` is shown, so keep writing it.
       */
      placeholderKey?: string
      /**
       * antd ColorPicker `showText`: write the hex value beside the swatch (default true)
       */
      showText?: boolean
      /**
       * antd ColorPicker `size`
       */
      size?: 'small' | 'middle' | 'large'
      /**
       * antd ColorPicker `disabled`
       */
      disabled?: boolean
    }
    /**
     * Per-field overrides evaluated against the apiRef response, so one authored widget can render live cluster data. Each entry replaces one value inside widgetData.
     */
    widgetDataTemplate?: {
      /**
       * A jq expression evaluated server-side against the apiRef response. Its result replaces the value at forPath.
       */
      expression?: string
      /**
       * Dot-path inside widgetData whose value this expression replaces, for example `items[0].title`.
       */
      forPath?: string
    }[]
  }
  /**
   * Widget API version. Defaults to v1beta1.
   */
  version: string
}
