export interface FileInput {
  /**
   * FileInput is a form-control widget: it takes one file (chosen or dropped), checks it in the browser, and holds it as ONE string, a data address (`data:<type>;base64,<bytes>`), or an empty string when no file is set. It renders inside a Form widget's context and binds its value by `name`, so it takes part in the form's dirty state, its unsaved-changes bar, Discard and the confirmation (which name the file by its type and size, never by its contents).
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
       * the Form field this control is bound to, a flat path like the other form controls. The field holds ONE string: the chosen file as a data address, or an empty string when no file is set.
       */
      name: string
      /**
       * the field's label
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
       * whether the field must hold a file before the form can be saved
       */
      required?: boolean
      /**
       * whether the control is locked (the reason belongs in the form, next to it)
       */
      disabled?: boolean
      /**
       * the file types the control takes, by media type. A file's type is decided from its extension AND its first bytes, never from the name alone; a file of another type is refused, with the reason shown under the field. Omit it to take every type listed here.
       *
       * @minItems 1
       */
      accept?: [
        'image/png' | 'image/svg+xml' | 'image/jpeg' | 'image/webp' | 'image/gif' | 'application/pdf',
        ...('image/png' | 'image/svg+xml' | 'image/jpeg' | 'image/webp' | 'image/gif' | 'application/pdf')[]
      ]
      /**
       * the largest file, in bytes. Checked before the file is read; a larger file is refused with its own size and this limit in the message.
       */
      maxBytes?: number
      /**
       * images only: the largest width or height, in pixels. A larger image is refused.
       */
      maxPixels?: number
      /**
       * images only: when true the image must be square (width equals height, within one pixel). An SVG is judged by its width and height, else its viewBox.
       */
      square?: boolean
      /**
       * `image` draws the chosen file in an `<img>` beside the control (never as inline markup, so an SVG cannot run anything). `none` draws nothing.
       */
      preview?: 'none' | 'image'
      /**
       * a check run on the file before it is accepted. `svg` tells the person what is wrong with an SVG and refuses active content (a script, an event attribute, a picture or style from another address, embedded HTML, a DOCTYPE or entities); it keeps only the cleaned result, and drops editor leftovers (comments, metadata) without a word. It helps the person; it is NOT what protects, which is that the file is only shown through an `<img>` and served with a content security policy.
       */
      inspect?: 'none' | 'svg'
      /**
       * the height in pixels the preview image is drawn at, so it shows the file the way it will really look where it is used (the menu draws a saved logo 24 pixels high). Without it the image is drawn up to 48 pixels high.
       */
      previewHeight?: number
      /**
       * the widest the preview image may be, in pixels: a wider picture is scaled down to fit, as it is where it is used (the menu is 188 pixels wide for a logo). Without it the image is limited only by the width of the field.
       */
      previewWidth?: number
      /**
       * the NAME of a theme colour token (without the leading `--`, e.g. `krateo-color-background-surface`) the image is shown on elsewhere in the product, so it follows the theme. The preview is drawn on that colour, and an image that barely differs from it draws a warning (not a refusal) under the field. Without it the preview sits on the page surface and nothing is judged.
       */
      surface?: string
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
