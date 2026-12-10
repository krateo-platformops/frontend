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
