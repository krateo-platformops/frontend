export interface ThemePreview {
  /**
   * ThemePreview draws a small sample of the portal (a sidebar with menu items, a card, a status tag and a primary button) in the colours, font and sidebar the surrounding Form currently holds, so a theme can be judged before it is saved. It reads the Form's live values under the Theme's own field paths (token.colorPrimary, token.colorBgContainer, token.colorBgLayout, token.colorBorder, token.colorText, token.fontFamily, token.fontSize, custom.sidebar.bgGradientStart, custom.sidebar.bgGradientEnd, custom.menu.itemColor, custom.menu.itemHoverColor, custom.menu.itemSelectedBg, custom.menu.itemSelectedColor, mode); a value the Form does not hold shows the portal's default for it. It is display-only and submits nothing.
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
       * the name shown at the top of the sample sidebar
       */
      brand?: string
      /**
       * the values for the placeholders of the message `brandKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `brandKey`; if the message needs a value that is not here, `brand` is shown.
       */
      brandParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `brand`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `brand` is shown, so keep writing it.
       */
      brandKey?: string
      /**
       * when true, a line under the sample says how readable the Form's text colour is on its card and page background colours (WCAG contrast ratio, AA asks for 4.5 : 1), and warns when either falls below it, so an unreadable theme is seen before it is saved. A colour that is not a hex or rgb value is left out of the check. Absent or false: the sample is drawn alone.
       */
      contrastCheck?: boolean
      /**
       * the labels of the sample sidebar's menu items, in order
       */
      menuItems?: string[]
      /**
       * the i18n message keys for `menuItems`, by position: the key at index N names the message for the label at index N, as `<area>.<widget>.<field>`. When the catalog has an entry for it the sample shows that text in the viewer's language; otherwise the label at the same position in `menuItems` is shown, so keep writing it. An empty entry, or a position past the end of this list, shows the label as written.
       */
      menuItemKeys?: string[]
      /**
       * which menu item (0-based) is drawn selected
       */
      selectedIndex?: number
      /**
       * the sample page's heading
       */
      heading?: string
      /**
       * the values for the placeholders of the message `headingKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `headingKey`; if the message needs a value that is not here, `heading` is shown.
       */
      headingParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `heading`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `heading` is shown, so keep writing it.
       */
      headingKey?: string
      /**
       * the text inside the sample card
       */
      body?: string
      /**
       * the values for the placeholders of the message `bodyKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `bodyKey`; if the message needs a value that is not here, `body` is shown.
       */
      bodyParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `body`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `body` is shown, so keep writing it.
       */
      bodyKey?: string
      /**
       * the word on the sample status tag
       */
      tag?: string
      /**
       * the values for the placeholders of the message `tagKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tagKey`; if the message needs a value that is not here, `tag` is shown.
       */
      tagParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `tag`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tag` is shown, so keep writing it.
       */
      tagKey?: string
      /**
       * the label of the sample primary button
       */
      buttonLabel?: string
      /**
       * the values for the placeholders of the message `buttonLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `buttonLabelKey`; if the message needs a value that is not here, `buttonLabel` is shown.
       */
      buttonLabelParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `buttonLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `buttonLabel` is shown, so keep writing it.
       */
      buttonLabelKey?: string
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
