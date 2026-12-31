export interface Button {
  /**
   * widget version
   */
  version: string
  /**
   * Button represents an interactive component which, when clicked, triggers a specific business logic defined by its `clickActionId`
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
    /**
     * The properties Button renders. Where Button wraps an antd component these are antd's own prop names, so antd's documentation for that component describes them.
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
       * the actions of the widget
       */
      actions: {
        /**
         * rest api call actions triggered by the widget
         */
        rest?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * the identifier of the k8s custom resource that should be represented
           */
          resourceRefId?: string
          /**
           * builds the object this action writes to from the row it was fired on, so ONE row action serves a list of mixed kinds (Pause on every row of the Compositions list). Each value is text with `${field}` placeholders of the row (a Table or Listy row action; the fields are the row's own values). Without a `resourceRefId` the target is the whole destination: give it a `verb` and the action's own `payload` (no ref is declared, so there is nothing for snowplow to filter on a placeholder). With one, the ref's verb and payload are used and only its path is replaced by the target. A row on which any placeholder has no plain value gets NO action (it is not drawn), and if one is fired anyway nothing is sent and the person is told: a write never goes to a half-built target. Confirmations (including typeToConfirm), `disabledWhenKey` and `disabledReason` work unchanged, and the write is made with the caller's own permissions.
           */
          target?: {
            /**
             * the write's verb when the action names no `resourceRefId`. With a `resourceRefId` it is ignored: the ref's verb is used.
             */
            verb?: 'POST' | 'PUT' | 'PATCH' | 'DELETE'
            /**
             * the object's apiVersion, e.g. `${apiVersion}` (`group/version`, or `v1` for the core group)
             */
            apiVersion: string
            /**
             * the object's plural resource name, e.g. `${resource}`
             */
            resource: string
            /**
             * the object's name, e.g. `${name}`
             */
            name: string
            /**
             * the object's namespace, e.g. `${namespace}`. Leave it out for a cluster-scoped object.
             */
            namespace?: string
            /**
             * optional: a SUBRESOURCE of the object, e.g. `status`, so a write that must go to the subresource (approving or revoking an object by a PATCH on its `status`) reaches it. Passed to snowplow's `/call` as the `subresource` query parameter, which bypasses the cache for it. One path segment: lowercase letters, digits and `-`, starting and ending with a letter or digit (no `/`, `?`, `#` or `%`); anything else makes the target unbuildable and nothing is sent. A step-up policy that gates the write must name it `<resource>/<subresource>` (e.g. `grants/status`); one that names only `<resource>` does not cover it. Unset: no subresource, the write goes to the object as it always did.
             */
            subresource?: string
          }
          /**
           * whether user confirmation is required before triggering the action
           */
          requireConfirmation?: boolean
          /**
           * the words of the confirmation this action opens before it runs, written for the person deciding. It does not add a dialog: it changes the words of the one write confirmation that opens anyway (every POST, PUT, PATCH and DELETE, and a read-only action with requireConfirmation). When set, that dialog shows this title, message, optional alert and OK label, and folds its own technical facts (verb, resource, cluster, namespace and the YAML it will send) under a collapsed "What will be sent" disclosure. Without it, the dialog shows those facts as its body. Like any widgetData field it can be filled from widgetDataTemplate (forPath: actions.rest[0].confirmation).
           */
          confirmation?: {
            /**
             * the dialog title: a question naming what will happen, e.g. "Uninstall my-blueprint?"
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
             * one or two sentences under the title saying what the action does, e.g. "This removes the blueprint my-blueprint from the Platform."
             */
            message: string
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
            /**
             * an antd Alert under the message, for what the person should know before confirming (e.g. the compositions created from a blueprint). Leave it out when there is nothing to say.
             */
            alert?: {
              /**
               * the Alert's type: warning (amber), info or error
               */
              type: 'warning' | 'info' | 'error'
              /**
               * the Alert's text, e.g. "1 composition was created from it."
               */
              message: string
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
              /**
               * the name of a field of the row this action fires from (a Table or List row action) whose value is a list: the Alert then names those objects, one line each, taken from the row that was clicked. Each entry is a name, or an object with `label` and optionally `href`, `tag`, and `tagKey` with `tagParams` for a tag in the viewer's language (the same as `items`). A long list shows its first entries and counts the rest. Used for a confirmation written once for every row, e.g. "Removing this registry affects" the blueprints that use it. The list is the row's whole list, so "and N more" counts from all of it, not from what a page has loaded; the row must carry it whole. The dialog cannot tell "nothing is affected" from "the list could not be read": without a list in the row it shows no lines. A page that may fail to read the list must say so itself, e.g. in the Alert's `message` computed from the same read. With `items` also set, `items` is what the Alert shows.
               */
              itemsFrom?: string
              /**
               * the objects the Alert is about, one line each under its text
               */
              items?: {
                /**
                 * the object's name
                 */
                label: string
                /**
                 * where the label links to; it opens in a new tab, so the confirmation stays open
                 */
                href?: string
                /**
                 * a short neutral tag after the label, e.g. the object's own state word (Ready, Paused)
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
                 * the colour of this item's tag, beside the tag's own word: `success`, `warning`, `error` or `default` (no colour). Any other value reads as `default`. It only colours the tag, so give the tag a word too
                 */
                tone?: 'success' | 'warning' | 'error' | 'default'
              }[]
            }
            /**
             * the form values this confirmation lists as old to new, one line each, so the person sees what a Save changes. Each entry names a field of the submitting Form and the words the person knows it by. The Form fills `from` (what the form opened with) and `to` (what is being saved) when it submits, and the dialog lists only the entries whose value changed. An action no Form submits has no form values, so lists nothing.
             */
            changes?: {
              /**
               * the Form field's name: the key the Form collects the value under
               */
              name: string
              /**
               * what the person calls the field, e.g. "Primary colour"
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
               * filled in by the Form, not authored: the value the form opened with; empty when the field had none
               */
              from?: string
              /**
               * filled in by the Form, not authored: the value being saved; empty when the field is now empty
               */
              to?: string
            }[]
            /**
             * at most eight answers of the submitting Form that this confirmation says in its own words, so a title or message can name what the person has just chosen ("Share with maria.verdi?"). Each entry fills one placeholder of the message that `titleKey` or `messageKey` names: the Form reads the answer as the person submits and hands it over as that placeholder's value; the sentence itself stays the catalog's. A name also written by hand in `titleParams` or `messageParams` is refused. A secret field is never read: the mask stands in its place. If an entry cannot be filled (the field is not in the Form, or it is a group, an object or a list of objects) nothing is filled and the dialog shows the literal `title` and `message`, which the chart always writes beside the keys. Read by the Form only.
             */
            fields?: {
              /**
               * the placeholder name in the message, e.g. `who` for `{who}`
               */
              param: string
              /**
               * the Form field whose answer fills it: the field's whole name as one key, else its path (`group.name`); a leaf, never a group
               */
              field: string
              /**
               * for a choice: `value` asks for the stored value (the const); absent, the option's title in the viewer's language
               */
              as?: 'value'
              /**
               * for a list: how many are named before `moreKey` says how many more (default 3)
               */
              maxItems?: number
              /**
               * for text: where it is cut with an ellipsis (default 80)
               */
              maxLength?: number
              /**
               * the catalog key of the message that names a list's rest, with `{head}` (also `{shown}`) and `{count}`; default `app.common.action-confirmation.list-more`
               */
              moreKey?: string
              /**
               * the catalog key of the word for an optional field left empty; default `app.common.action-confirmation.no-value` ("none")
               */
              emptyKey?: string
            }[]
            /**
             * asks the person to type a name before the OK button is enabled, so a destructive action cannot be confirmed by habit. The dialog shows an input labelled with the name to type; OK stays disabled until the typed text equals `value` exactly (surrounding spaces are ignored, capitals count). The dialog's own words come from the catalog, not from here. `value` may contain `${field}` placeholders, filled at click time from the row the action was fired on (Table and Listy rowActions) or from the submitting Form's values, so one action serves every row; a field that holds a list is said the way a person would ("a, b and c", "a, b, c and 4 more", "none"), never as JSON; the same `${field}` placeholders work in this confirmation's title, message, alert and OK label, and in the values of its `...Params`. If a placeholder in `value` cannot be filled, the action does not run and the person is told so: the gate is never dropped.
             */
            typeToConfirm?: {
              /**
               * the exact text the person must type, e.g. the object's name, or `${name}` to take it from the clicked row
               */
              value: string
              /**
               * optional: ask for the name only when a value of the row, or of the submitting Form, is one of these, e.g. `{"field": "replicas", "values": ["0"]}` for a form that also stops something. With any other value the dialog is the plain confirmation. If the field has no plain value the name is asked: the gate is only left out when the value is known.
               */
              when?: {
                /**
                 * the name of the field to look at
                 */
                field: string
                /**
                 * the values, as text, for which the name is asked
                 *
                 * @minItems 1
                 */
                values: [string, ...string[]]
              }
            }
            /**
             * the OK button's label: the verb the action performs, e.g. "Uninstall". The button is danger-styled when the write deletes, as without a confirmation
             */
            okLabel: string
            /**
             * the values for the placeholders of the message `okLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okLabelKey`; if the message needs a value that is not here, `okLabel` is shown.
             */
            okLabelParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `okLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okLabel` is shown, so keep writing it.
             */
            okLabelKey?: string
            /**
             * a line of text below the alert (below the message when there is no alert), e.g. what holds for what the alert does not list. Absent or empty: no line. It may carry `${field}` placeholders like the other words of the confirmation
             */
            note?: string
            /**
             * the values for the placeholders of the message `noteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noteKey`; if the message needs a value that is not here, `note` is shown.
             */
            noteParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `note`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `note` is shown, so keep writing it.
             */
            noteKey?: string
            /**
             * why the OK button cannot be used now. With text here the OK button stays locked, and says this text as its tooltip and to a screen reader; the same sentence is also drawn in the dialog, unless it already stands there (as the message, the alert's text or the note). Absent or empty: OK is usable. A locked OK without a reason cannot exist
             */
            okDisabledReason?: string
            /**
             * the values for the placeholders of the message `okDisabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okDisabledReasonKey`; if the message needs a value that is not here, `okDisabledReason` is shown.
             */
            okDisabledReasonParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `okDisabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okDisabledReason` is shown, so keep writing it.
             */
            okDisabledReasonKey?: string
          }
          /**
           * a message that will be displayed inside a toast in case of error
           */
          errorMessage?: string
          /**
           * the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown.
           */
          errorMessageParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it.
           */
          errorMessageKey?: string
          /**
           * what the person can do about a refused write, shown under "Details" of the refusal toast ahead of the status and the server's own text, e.g. which permission is missing or whom to ask. The toast's one sentence stays the action's `errorMessage` (or the standard one); this is the longer help behind it. Omit it for no change.
           */
          errorDetails?: string
          /**
           * the values for the placeholders of the message `errorDetailsKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorDetailsKey`; if the message needs a value that is not here, `errorDetails` is shown.
           */
          errorDetailsParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `errorDetails`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorDetails` is shown, so keep writing it.
           */
          errorDetailsKey?: string
          /**
           * what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change.
           */
          errorMessageCases?: {
            /**
             * the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status.
             */
            status?: string
            /**
             * a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone.
             */
            when?: string
            /**
             * the i18n message key of the sentence to show, as `<area>.<widget>.<field>`.
             */
            key: string
            /**
             * the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives.
             */
            params?: {
              [k: string]: number | string
            }
            /**
             * the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`.
             */
            fallback?: string
          }[]
          /**
           * name of an ARRAY field in the submitted values: the action fans out into ONE ordered write per element (for each write, that field is replaced by the single element before payload/payloadToOverride interpolation). The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics); onEventNavigateTo is not supported on a fan-out action
           */
          fanOutPath?: string
          /**
           * ordered list of DISTINCT writes applied as ONE gated set (e.g. one Form submit creating a Role AND its RoleBinding): each op resolves its OWN resourceRefId (verb + path + payload base) and builds its OWN payload/payloadToOverride against the SAME submitted values. The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics). Mutually exclusive with fanOutPath; onEventNavigateTo is not supported on a multi-op action. The action's own top-level payload/payloadToOverride are IGNORED when ops is present and its top-level resourceRefId is ignored for dispatch (it must still name a valid resource ref — point it at the first op's)
           */
          ops?: {
            /**
             * the identifier of the resource ref this op targets: its verb (must be mutating), path and payload base. Exactly one of `resourceRefId` and `await` is given
             */
            resourceRefId?: string
            /**
             * an entry that writes nothing and WAITS: the set goes on to the next entry only when what this entry reads satisfies `until`. Give it instead of `resourceRefId` (exactly one of the two). It reads with the signed-in person's own token through `/call?`, like `readFirst`: once when it starts, again whenever the platform's live-refresh stream says what it reads has changed, and once after that stream reconnects. It NEVER reads on a timer and has no time limit: it ends when `until` holds, when the person stops it, or when a read fails. While it waits the window says `message`, lists `entries` and offers only the stop button: closing the window, Esc and a click outside do nothing. A stop ends the whole set: nothing after this entry is sent, and what was sent before it is not undone. A read that does not answer 2xx, or an answer that is not JSON, ends the wait with a sentence and sends nothing after it. `.json` is the submitted values, or the action's own `payload` for an action with no form. A wait over a LIST gives `expected`, `seen` and `listed` instead of (or with) `until`: it is over only when every expected id was seen in the list as it was when the person confirmed and is missing from a later complete read. An id that was never seen is never gone (the window says it cannot follow and stays open), and an error, a refused or an unreadable list never counts as gone: it ends the wait as a failed read.
             */
            await?: {
              /**
               * for a wait over a list: a `${…}` jq expression over `.json` and `.before` that gives an array of ids (strings), the entries the set means to see go. `.before` is what the set read right before its first write, the list as it was when the person confirmed.
               */
              expected?: string
              /**
               * for a wait over a list: a `${…}` jq expression over `.json` and `.read` (one complete read) that gives an array of ids (strings), the entries that list holds now. Give anything but an array when the read is not complete (more pages left, a stage that failed): that is an unreadable list and ends the wait as a failed read. Give a uid where the read has one, else `namespace/name`: an entry that disappears and comes back with a new uid is a new one.
               */
              listed?: string
              /**
               * the path of the GET: text, or a `${…}` jq expression over `.json` that gives it. It must begin with `/call?`, the one way the portal reads. Anything else is refused as a wrong set-up and nothing is sent.
               */
              path: string
              /**
               * for a wait over a list: a `${…}` jq expression over `.json` and `.before` that gives an array of ids (strings), the entries that list held when the person confirmed. Only an expected id that is in it can count as gone.
               */
              seen?: string
              /**
               * a `${…}` jq expression over `.json`, `.read` (this entry's answer) and, for a wait over a list, `.gone` and `.left` (the expected ids that are gone, and those that are not yet). The wait ends only when it gives exactly `true`; anything else, including an expression that does not evaluate, keeps waiting.
               */
              until?: string
              /**
               * the sentence at the top of the waiting window, e.g. how many of the things being waited for are done. Like `successMessage` it may be a `${…}` jq expression. `messageKey` names the catalog message for it.
               */
              message?: string
              /**
               * the sentence of the window when a complete read of a wait over a list holds an entry that was not in the list the person confirmed (a new one, or one that came back under a new id): nothing more is sent. Like `message` it may be a `${…}` jq expression; `newMessageKey` names its catalog message. Without it the platform says so in its own words.
               */
              newMessage?: string
              /**
               * the i18n message key for `newMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `newMessage` is shown, so keep writing it.
               */
              newMessageKey?: string
              /**
               * the values for the placeholders of the message `newMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `newMessageKey`; if the message needs a value that is not here, `newMessage` is shown.
               */
              newMessageParams?: {
                [k: string]: number | string
              }
              /**
               * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
               */
              messageKey?: string
              /**
               * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
               */
              messageParams?: {
                [k: string]: number | string
              }
              /**
               * the title of the waiting window while it waits. Like `successMessage` it may be a `${…}` jq expression. `titleKey` names the catalog message for it.
               */
              title?: string
              /**
               * the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it.
               */
              titleKey?: string
              /**
               * the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown.
               */
              titleParams?: {
                [k: string]: number | string
              }
              /**
               * the title of the window after a stop. `stoppedTitleKey` names the catalog message for it.
               */
              stoppedTitle?: string
              /**
               * the i18n message key for `stoppedTitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `stoppedTitle` is shown, so keep writing it.
               */
              stoppedTitleKey?: string
              /**
               * the values for the placeholders of the message `stoppedTitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `stoppedTitleKey`; if the message needs a value that is not here, `stoppedTitle` is shown.
               */
              stoppedTitleParams?: {
                [k: string]: number | string
              }
              /**
               * the title of the window when a write AFTER this entry is refused: the window then says that write's own `errorMessage` and lists `entries` as they were last read. `refusedTitleKey` names the catalog message for it.
               */
              refusedTitle?: string
              /**
               * the i18n message key for `refusedTitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `refusedTitle` is shown, so keep writing it.
               */
              refusedTitleKey?: string
              /**
               * the values for the placeholders of the message `refusedTitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `refusedTitleKey`; if the message needs a value that is not here, `refusedTitle` is shown.
               */
              refusedTitleParams?: {
                [k: string]: number | string
              }
              /**
               * the words beside an entry whose `state` is `other` (listed, but not one of the things being waited for). `otherLabelKey` names the catalog message for it.
               */
              otherLabel?: string
              /**
               * the i18n message key for `otherLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `otherLabel` is shown, so keep writing it.
               */
              otherLabelKey?: string
              /**
               * the values for the placeholders of the message `otherLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `otherLabelKey`; if the message needs a value that is not here, `otherLabel` is shown.
               */
              otherLabelParams?: {
                [k: string]: number | string
              }
              /**
               * the text of the progress bar the window shows when `entries` lists at least one: how far the wait is, e.g. "2 of 3 deleted". The bar counts the entries whose `state` is `done` against all of them; this text is its label (and the label a screen reader reads). Like `successMessage` it may be a `${…}` jq expression over `.json` and `.read`, worked out at each read. `progressKey` names the catalog message for it.
               */
              progress?: string
              /**
               * the i18n message key for `progress`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `progress` is shown, so keep writing it.
               */
              progressKey?: string
              /**
               * the values for the placeholders of the message `progressKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `progressKey`; if the message needs a value that is not here, `progress` is shown.
               */
              progressParams?: {
                [k: string]: number | string
              }
              /**
               * a line of text under the list while the window waits, e.g. what happens once the wait is over. Like `successMessage` it may be a `${…}` jq expression over `.json` and `.read`, worked out at each read. `noteKey` names the catalog message for it.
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
               * a line of text under the list after a stop, e.g. what is still going on; with a count in its parameters a catalog message can be an ICU plural. Like `successMessage` it may be a `${…}` jq expression over `.json` and `.read` (the last answer). `stoppedNoteKey` names the catalog message for it.
               */
              stoppedNote?: string
              /**
               * the i18n message key for `stoppedNote`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `stoppedNote` is shown, so keep writing it.
               */
              stoppedNoteKey?: string
              /**
               * the values for the placeholders of the message `stoppedNoteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `stoppedNoteKey`; if the message needs a value that is not here, `stoppedNote` is shown.
               */
              stoppedNoteParams?: {
                [k: string]: number | string
              }
              /**
               * a `${…}` jq expression over `.json`, `.read` and, for a wait over a list, `.gone`, `.left` and `.fresh` (the ids of a complete read that were not in the confirmed list) giving the list the window shows, in order: `[{name, namespace, state, since}]`, `namespace` (optional) shown after the name so two entries with the same name stay apart, `state` being `done`, `waiting` or `other`, `since` an ISO time (optional) that `waitingLabel` shows. A list that cannot be worked out is not shown.
               */
              entries?: string
              /**
               * the words beside an entry whose `state` is `done`. `doneLabelKey` names the catalog message for it.
               */
              doneLabel?: string
              /**
               * the i18n message key for `doneLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `doneLabel` is shown, so keep writing it.
               */
              doneLabelKey?: string
              /**
               * the values for the placeholders of the message `doneLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `doneLabelKey`; if the message needs a value that is not here, `doneLabel` is shown.
               */
              doneLabelParams?: {
                [k: string]: number | string
              }
              /**
               * the words beside an entry whose `state` is `waiting`; `{since}` in the catalog message is that entry's `since`, written by the browser in the viewer's zone. `waitingLabelKey` names the catalog message for it.
               */
              waitingLabel?: string
              /**
               * the i18n message key for `waitingLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `waitingLabel` is shown, so keep writing it.
               */
              waitingLabelKey?: string
              /**
               * the values for the placeholders of the message `waitingLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `waitingLabelKey`; if the message needs a value that is not here, `waitingLabel` is shown.
               */
              waitingLabelParams?: {
                [k: string]: number | string
              }
              /**
               * what the person is told about leaving the page while it waits: nothing goes on by itself once the page is closed or reloaded. `keepOpenMessageKey` names the catalog message for it.
               */
              keepOpenMessage?: string
              /**
               * the i18n message key for `keepOpenMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `keepOpenMessage` is shown, so keep writing it.
               */
              keepOpenMessageKey?: string
              /**
               * the values for the placeholders of the message `keepOpenMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `keepOpenMessageKey`; if the message needs a value that is not here, `keepOpenMessage` is shown.
               */
              keepOpenMessageParams?: {
                [k: string]: number | string
              }
              /**
               * the label of the stop button, which has the focus while the window waits. `stopLabelKey` names the catalog message for it.
               */
              stopLabel?: string
              /**
               * the i18n message key for `stopLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `stopLabel` is shown, so keep writing it.
               */
              stopLabelKey?: string
              /**
               * the values for the placeholders of the message `stopLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `stopLabelKey`; if the message needs a value that is not here, `stopLabel` is shown.
               */
              stopLabelParams?: {
                [k: string]: number | string
              }
              /**
               * the sentence the window says after a stop: what is still going on and that what was done is not undone. May be a `${…}` jq expression over `.json` and `.read` (the last answer). `stoppedMessageKey` names the catalog message for it.
               */
              stoppedMessage?: string
              /**
               * the i18n message key for `stoppedMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `stoppedMessage` is shown, so keep writing it.
               */
              stoppedMessageKey?: string
              /**
               * the values for the placeholders of the message `stoppedMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `stoppedMessageKey`; if the message needs a value that is not here, `stoppedMessage` is shown.
               */
              stoppedMessageParams?: {
                [k: string]: number | string
              }
            }
            /**
             * name of an ARRAY field in the submitted values: this op expands into ONE write per element, in the array's order (for each write that field is replaced by the single element before payload/payloadToOverride interpolation), e.g. one DELETE per access grant beside the DELETE of the user. An array with nothing in it adds no write. Absent: the op is one write. Not the action's own top-level fanOutPath, which stays exclusive with ops
             */
            fanOutPath?: string
            /**
             * HTTP statuses that count as applied for this op: the set goes on to its next op and the outcome reports it as applied. For a create, `["409"]` is an object that is already there; for a delete, `["404"]` is one that is already gone. Only 4xx statuses other than 401, 403, 408 and 429 are accepted (a refused sign-in, a missing right, a timeout or a rate limit is never `already as wanted`). A `409` counts as applied only when the answer says the object already exists (reason AlreadyExists) and is not still being deleted; a conflict on an update, an object still being deleted, or an answer that cannot be read fails the op. Absent: any failure stops the set
             */
            okStatuses?: string[]
            /**
             * a `${...}` jq expression over the submitted values (`.json`): the entry joins the set only when it evaluates to true, so one submit can choose between sets of writes (for example one pair of writes when a scope field says `namespace` and another when it says `some`). Decided before anything is sent; an expression that cannot be evaluated sends nothing. Absent: the entry always joins
             */
            when?: string
            /**
             * static payload sent with this op's request
             */
            payload?: {
              [k: string]: unknown
            }
            /**
             * list of this op's payload fields to override dynamically (values interpolate against the same submitted values as every other op)
             */
            payloadToOverride?: {
              /**
               * name of the field to override
               */
              name: string
              /**
               * value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. `{unix}` is that same moment as whole unix seconds (`1766400005`), for a name the click makes unique: every `{now}` and `{unix}` of one send is the same instant. It needs no form.
               */
              value: string
            }[]
            /**
             * a message that will be displayed inside a toast when this op fails, in place of the set's own sentence (which counts what was applied). The first failing op's message is shown and the ops after it are not sent; the toast still says whether anything was applied before it. Say what already succeeded in the message when it matters (what the person has to do next).
             */
            errorMessage?: string
            /**
             * the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it.
             */
            errorMessageKey?: string
            /**
             * what the person can do about it when THIS op is the one that fails, shown under "Details" of the toast ahead of the status and the server's own text. The toast's one sentence stays this op's `errorMessage`. Plain text. Omit it for no change.
             */
            errorDetails?: string
            /**
             * the values for the placeholders of the message `errorDetailsKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorDetailsKey`; if the message needs a value that is not here, `errorDetails` is shown.
             */
            errorDetailsParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `errorDetails`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorDetails` is shown, so keep writing it.
             */
            errorDetailsKey?: string
            /**
             * the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown.
             */
            errorMessageParams?: {
              [k: string]: number | string
            }
            /**
             * what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change. On an op of an `ops` set: said when THIS op is the one that fails (the first failing op's message is shown; the ops after it are not sent).
             */
            errorMessageCases?: {
              /**
               * the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status.
               */
              status?: string
              /**
               * a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone.
               */
              when?: string
              /**
               * the i18n message key of the sentence to show, as `<area>.<widget>.<field>`.
               */
              key: string
              /**
               * the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives.
               */
              params?: {
                [k: string]: number | string
              }
              /**
               * the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`.
               */
              fallback?: string
            }[]
            /**
             * the same as the action's `onErrorSetExtras`, for THIS op when it is the one that fails: key -> a `${…}` jq expression over the error body as `.response` (and the submitted values as `.json`), or plain text. A transport failure with no answer sets nothing.
             */
            onErrorSetExtras?: {
              [k: string]: string
            }
          }[]
          /**
           * a message that will be displayed inside a toast in case of success
           */
          successMessage?: string
          /**
           * the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown.
           */
          successMessageParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it.
           */
          successMessageKey?: string
          /**
           * what to do when the server refuses the write with 409 (the object changed since the page read it): read the object again, compare what the page showed with what is there now, and when nothing the page showed changed, send the same write once more. Without it a 409 shows the error and stops. It fires only when the payload carries `metadata.resourceVersion` (without one a 409 can mean something else, such as `already exists`, and shows the error as before). The write is repeated ONCE: a second 409, an object that cannot be read, a `shown` that is empty or an `unchanged` that is not exactly `true` all stop with the error, and nothing is sent on a guess. The repeat sends the same payload with only `metadata.resourceVersion` replaced by the one just read, needs no second confirmation, and is its own entry in the audit log next to the refused one. When it stops because something changed, the person reads one sentence (`errorMessage`, `errorMessageKey` or `errorMessageCases` of the action win over it), the page's widgets read again, and what was typed in a form stays; `onErrorSetExtras` expressions can read `.shown` and `.current` besides `.response` and `.json`, so a chart can say in words WHAT changed. Applies to a single write: ignored with `ops` or `fanOutPath`.
           */
          onConflict?: {
            /**
             * `id` of a `resourcesRefs` item with verb GET for the same object; its answer is the current object (`.current`).
             */
            reread: string
            /**
             * what the page showed of the object: a map of texts, filled like any other field of the widget (a `widgetDataTemplate` entry reading the object the page read). A value that is not text is written as JSON text (`tojson`) and read back with `fromjson` in `unchanged`. It is the baseline `unchanged` compares with.
             */
            shown: {
              [k: string]: string
            }
            /**
             * a `${…}` jq expression over `.shown`, `.current` (the object read again) and `.json` (the request body). Only exactly `true` means nothing the page showed has changed, so the write is repeated; `false`, any other value or an expression that fails to evaluate means changed, and the action stops. Compare only what the page showed, for example `${ (.shown.data | fromjson) == (.current.data | with_entries(select(.key | startswith("rollout-")))) }`; a key added meanwhile is caught by comparing the whole map (`shown.data` holds that map as JSON text). Write a comparison, never an expression that returns text.
             */
            unchanged: string
          }
          /**
           * makes the action check that a write really took effect, for a server that answers 2xx while silently ignoring part of the request (a CRD that prunes a field it does not know, say). A `${…}` jq expression evaluated after a 2xx over the same input as `successMessage`: the object the server answered is `.response`, the request body is `.json`. The check passes only when the result is exactly `true`; `false`, any other value, or an expression that fails to evaluate is a failed check. Write a comparison (`==`, `!=`, `and`, `//`), never an expression that returns text: the answer is read as JSON, so the text "true" would also read as true. Wanting a field set: `${ .response.spec.disabled == true }`; wanting it false or removed: `${ (.response.spec.disabled // false) != true }`. When the check fails the person gets a WARNING with `verifyFailedMessage` instead of the success toast, and nothing that follows only a success (navigating away, closing the form) happens; the page is refreshed as after any write. Applies to a single write: it is refused with `ops`, `fanOutPath` or `onEventNavigateTo`.
           */
          verify?: string
          /**
           * what the warning says when `verify` fails. Unset: a generic text saying the write was accepted but the change did not take effect. Like `successMessage` it may be a `${…}` jq expression.
           */
          verifyFailedMessage?: string
          /**
           * the i18n message key for `verifyFailedMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `verifyFailedMessage` is shown, so keep writing it.
           */
          verifyFailedMessageKey?: string
          /**
           * the values for the placeholders of the message `verifyFailedMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `verifyFailedMessageKey`; if the message needs a value that is not here, `verifyFailedMessage` is shown.
           */
          verifyFailedMessageParams?: {
            [k: string]: number | string
          }
          /**
           * for a write to the person's OWN preferences (their saved layout, say): a click the person makes writes at once, with no write confirmation, because they just chose it on the page. The same action pressed on their behalf by an agent (Agentiko) keeps the standard write confirmation, with the words of `confirmation`. The write is audited either way, and carries no confirmation id when nobody confirmed it. Leave it unset for anything that is not the person's own setting.
           */
          confirmAgentOnly?: boolean
          /**
           * makes the success toast carry an Undo button. Pressed, it sends the SAME request again (same target, verb and payload) with the fields of `restore` put back, so it undoes what the action replaced: give it the values as they were, which a widgetDataTemplate fills from the data (forPath: actions.rest[0].undo.restore). The values are literal text, never `${…}`. The toast stays for ten seconds, or until Undo is pressed. Undo is a write like any other: it is audited and, unless the action sets `confirmAgentOnly`, it asks for the standard write confirmation.
           */
          undo?: {
            /**
             * the Undo button's text. Absent, "Undo".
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
             * the payload fields the undo puts back, each as it was before the action
             */
            restore: {
              /**
               * path of the field in the request body
               */
              name: string
              /**
               * the field's value as it was, as literal text
               */
              value: string
            }[]
          }
          /**
           * url to navigate to after successful execution
           */
          onSuccessNavigateTo?: string
          /**
           * extras the page's other widgets read, set from the answer once the write succeeded: key -> a `${…}` jq expression over the same input as `successMessage` (the object the server answered is `.response`, the request body is `.json`), or plain text kept as written. They live in this page's memory only: never in the address bar or the history, never stored, and they ride in the body of the sibling widgets' reads, not their URL. A value that is a string, number or boolean is kept as text; anything else is kept as its JSON text. Each value is cut at 512 characters and at most 16 keys are kept, so put a flag or a short message here and a long result in a stored object the sibling reads. A sibling reads them as `.<key>` in its `widgetDataTemplate` (snowplow merges extras into the top level of the template data, and a key the data already has wins over an extra of the same name, so choose names the page's RESTActions do not use); setting one reloads every widget on the page. `slice` and `error` are refused, and so is any name a RESTAction on the page uses as a stage name or `errorKey` (snowplow answers that read with a 400): give the keys a distinctive prefix, such as `probe` Leaving the page clears them all, and a Form's `clearExtrasOnEdit` clears chosen ones when a value is edited. Nothing is set when the write fails (see `onErrorSetExtras`). Applies to a single write: ignored with `ops` or `fanOutPath`
           */
          onSuccessSetExtras?: {
            [k: string]: string
          }
          /**
           * the same as `onSuccessSetExtras`, for a write the server refused: key -> a `${…}` jq expression over the error body as `.response` (and the request body as `.json`), or plain text. Lets a sibling widget show why a probe failed. A transport failure with no answer sets nothing. Applies to a single write: ignored with `ops` (each op carries its own) or `fanOutPath`
           */
          onErrorSetExtras?: {
            [k: string]: string
          }
          /**
           * conditional navigation triggered by a specific event
           */
          onEventNavigateTo?: {
            /**
             * identifier of the awaited event reason
             */
            eventReason: string
            /**
             * url to navigate to when the event is received
             */
            url: string
            /**
             * the timeout in seconds to wait for the event
             */
            timeout?: number
            /**
             * Re-fetch the route table before navigating. Set it when the action creates its own destination — publishing a new page, for example — so the route exists by the time the navigation happens.
             */
            reloadRoutes?: boolean
            /**
             * message to display while waiting for the event
             */
            loadingMessage?: string
            /**
             * the values for the placeholders of the message `loadingMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `loadingMessageKey`; if the message needs a value that is not here, `loadingMessage` is shown.
             */
            loadingMessageParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `loadingMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `loadingMessage` is shown, so keep writing it.
             */
            loadingMessageKey?: string
          }
          /**
           * type of action to execute
           */
          type: 'rest'
          /**
           * array of headers as strings, format 'key: value'
           *
           * Items: key and value as a single, example: 'x-custom-header: value'
           */
          headers: string[]
          /**
           * static payload sent with the request
           */
          payload?: {
            [k: string]: unknown
          }
          /**
           * list of payload fields to override dynamically
           */
          payloadToOverride?: {
            /**
             * name of the field to override
             */
            name: string
            /**
             * value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. `{unix}` is that same moment as whole unix seconds (`1766400005`), for a name the click makes unique: every `{now}` and `{unix}` of one send is the same instant. It needs no form.
             */
            value: string
          }[]
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
          /**
           * reads what the action depends on right before it writes, and writes only if it still holds. Each entry of `reads` is a GET the portal makes with the person's own sign-in; its answer is `.read.<name>` (a list, in the order of the picked values, when the entry has `each`) next to `.json` in every `${…}` of the action: `payloadToOverride` (`.index` too, the place of the element, in a fan-out write), `ops` entries and their `when`, `mustHold`, and the `successMessage` of a single write. The order is: read, check `mustHold`, build what will be sent, the confirmation (it shows what will really be sent), the second factor if one is needed, then the reads run AGAIN right before the first write and what will be sent is built again; if `mustHold` no longer holds or anything to be sent is different, nothing is sent and the person is told. The `when` of an `ops` entry is part of that: it is decided again from the new answers. A set (`ops`, `fanOutPath`) that stopped part-way for a verification makes the same check again before it goes on, for the writes still to be sent. The set's own writes are there by then, so a read or a `mustHold` that holds only without them (an object that must not exist yet, or one the set has deleted) ends the set at that point: check only what the set doesn't change itself. The same check runs again right before the repeat that `onConflict` sends after a 409 (after the object is read again and compared): if it no longer holds, or anything to be sent is different, the repeat is not sent and the person is told. A READ NEVER WRITES: a read is a GET, and a RESTAction it names must have no step with a writing verb (the chart lint refuses one). ALL OR NOTHING: a read that does not answer 2xx, an answer that is not JSON, or a `mustHold` check that is not exactly `true` sends nothing, and the action never falls back to the values the page was loaded with. Works with a single write, with `ops` and with `fanOutPath`; not with `onEventNavigateTo`.
           */
          readFirst?: {
            /**
             * the GETs, made in this order; a `path` may read the answers of the entries before it as `.read.<name>`
             *
             * @minItems 1
             */
            reads: [
              {
                /**
                 * the name the answer is read by: `.read.<name>`. Unique in the list.
                 */
                name: string
                /**
                 * the path of the GET: text, or a `${…}` jq expression over `.json` (the submitted values) and `.read` (the entries before this one) that gives it. It must begin with `/call?`: the one way the portal reads, with the signed-in person's token. Anything else is refused as a wrong set-up and nothing is sent.
                 */
                path: string
                /**
                 * name of an ARRAY field in the submitted values: one GET per element, in the array's order, the element standing in for the field in `path`; `.read.<name>` is then a list in the same order. A field that is not among the submitted values has no elements, so the list is empty; one that holds something else than an array stops the action. Every read must answer 2xx, or nothing is sent.
                 */
                each?: string
              },
              ...{
                /**
                 * the name the answer is read by: `.read.<name>`. Unique in the list.
                 */
                name: string
                /**
                 * the path of the GET: text, or a `${…}` jq expression over `.json` (the submitted values) and `.read` (the entries before this one) that gives it. It must begin with `/call?`: the one way the portal reads, with the signed-in person's token. Anything else is refused as a wrong set-up and nothing is sent.
                 */
                path: string
                /**
                 * name of an ARRAY field in the submitted values: one GET per element, in the array's order, the element standing in for the field in `path`; `.read.<name>` is then a list in the same order. A field that is not among the submitted values has no elements, so the list is empty; one that holds something else than an array stops the action. Every read must answer 2xx, or nothing is sent.
                 */
                each?: string
              }[]
            ]
            /**
             * checks, made in this order after the reads (and again after the second reads). The first that does not hold stops the action with nothing sent, and says its own `message`. All of them must hold for the action to go on.
             */
            mustHold?: {
              /**
               * a `${…}` jq expression over `.json` (the submitted values), `.read` (the answers) and, for a fan-out, nothing else. It holds only when it gives exactly `true`; `false`, any other value, an expression that does not evaluate, or text that is not an expression stops the action with nothing sent.
               */
              that: string
              /**
               * what the person is told when THIS check does not hold. Unset: a generic sentence saying that what the action depends on is no longer as it was when the page was opened. Like `successMessage` it may be a `${…}` jq expression. `messageKey` names the catalog message for it, as for every text; unlike every other `messageParams`, a string value there that is a `${…}` jq expression over `.json` and `.read` is worked out when the check fails, so the sentence can name what was read (the one that was replaced).
               */
              message?: string
              /**
               * the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it.
               */
              messageKey?: string
              /**
               * the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown.
               */
              messageParams?: {
                [k: string]: number | string
              }
            }[]
          }
        }[]
        /**
         * service actions: change something in a service that is not the Kubernetes API, with the person's token. Fire one from a Button (`clickActionId`), a Form submit, a Dropdown item, or a Table or Listy row action (`rowActions[].actionId`). The browser sends the change to a service on the portal's own address that the installation lists (config `SERVICE_ACTIONS`); the request goes only to that service's path prefix, with the token in the `Authorization` header and no cookies. The body, confirmation, waiting state, messages, `errorMessageCases` and navigation are those of `rest`. Afterwards the page rereads what it shows. A public page can't use this action. A connection that breaks after the request was sent means nobody knows whether it was done: the page says so and rereads, and never sends again by itself. One request per click.
         */
        service?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * type of action to execute
           */
          type: 'service'
          /**
           * the name of a service the installation lists in its configuration (config `SERVICE_ACTIONS`), never an address. A service that is not listed is not reachable: the action is drawn disabled, with a reason, and nothing is sent.
           */
          service: string
          /**
           * the verb of the change. There is no GET: this action changes something.
           */
          method: 'POST' | 'PUT' | 'PATCH' | 'DELETE'
          /**
           * where the change goes, relative to the service's path prefix, starting with `/`, e.g. `/groups/${id}/members`. Optional: without it the request goes to the prefix itself (no trailing slash is added: that is another address). A `${name}` placeholder takes a value from the row (a row action), the form's values (a Form submit) or the page's parameters, the row or form first and then the page, and is encoded as ONE path segment (a value that would become `.` or `..` is refused); text next to a placeholder is kept as written (`/resources/${namespace}/apps/v1/deployments/${name}`). A placeholder with no plain value (missing, empty, a list) sends nothing and tells the person: a change is never sent to a half-built address. The path is a template: a whole path computed by an expression is not accepted, because the check on where the person's token may go has to see its fixed part. It carries no `?` or `#` (use `query`), and a `..` or an encoded dot is refused.
           */
          path?: string
          /**
           * the query parameters of the request: name -> text. Names are written as is. A value may carry `${name}` placeholders (the same three sources as `path`) and is encoded as ONE value, so a deletion can send the number a person confirmed (`{"people": "${people}"}` gives `DELETE …/{id}?people=5`). A value with no plain value means nothing is sent.
           */
          query?: {
            [k: string]: string
          }
          /**
           * list of payload fields to override dynamically
           */
          payloadToOverride?: {
            /**
             * name of the field to override
             */
            name: string
            /**
             * value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. `{unix}` is that same moment as whole unix seconds (`1766400005`), for a name the click makes unique: every `{now}` and `{unix}` of one send is the same instant. It needs no form.
             */
            value: string
          }[]
          /**
           * whether user confirmation is required before triggering the action
           */
          requireConfirmation?: boolean
          /**
           * the words of the confirmation this action opens before it runs, written for the person deciding. It does not add a dialog: it changes the words of the one write confirmation that opens anyway (every POST, PUT, PATCH and DELETE, and a read-only action with requireConfirmation). When set, that dialog shows this title, message, optional alert and OK label, and folds its own technical facts (verb, resource, cluster, namespace and the YAML it will send) under a collapsed "What will be sent" disclosure. Without it, the dialog shows those facts as its body. Like any widgetData field it can be filled from widgetDataTemplate (forPath: actions.rest[0].confirmation).
           */
          confirmation?: {
            /**
             * the dialog title: a question naming what will happen, e.g. "Uninstall my-blueprint?"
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
             * one or two sentences under the title saying what the action does, e.g. "This removes the blueprint my-blueprint from the Platform."
             */
            message: string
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
            /**
             * an antd Alert under the message, for what the person should know before confirming (e.g. the compositions created from a blueprint). Leave it out when there is nothing to say.
             */
            alert?: {
              /**
               * the Alert's type: warning (amber), info or error
               */
              type: 'warning' | 'info' | 'error'
              /**
               * the Alert's text, e.g. "1 composition was created from it."
               */
              message: string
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
              /**
               * the name of a field of the row this action fires from (a Table or List row action) whose value is a list: the Alert then names those objects, one line each, taken from the row that was clicked. Each entry is a name, or an object with `label` and optionally `href`, `tag`, and `tagKey` with `tagParams` for a tag in the viewer's language (the same as `items`). A long list shows its first entries and counts the rest. Used for a confirmation written once for every row, e.g. "Removing this registry affects" the blueprints that use it. The list is the row's whole list, so "and N more" counts from all of it, not from what a page has loaded; the row must carry it whole. The dialog cannot tell "nothing is affected" from "the list could not be read": without a list in the row it shows no lines. A page that may fail to read the list must say so itself, e.g. in the Alert's `message` computed from the same read. With `items` also set, `items` is what the Alert shows.
               */
              itemsFrom?: string
              /**
               * the objects the Alert is about, one line each under its text
               */
              items?: {
                /**
                 * the object's name
                 */
                label: string
                /**
                 * where the label links to; it opens in a new tab, so the confirmation stays open
                 */
                href?: string
                /**
                 * a short neutral tag after the label, e.g. the object's own state word (Ready, Paused)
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
                 * the colour of this item's tag, beside the tag's own word: `success`, `warning`, `error` or `default` (no colour). Any other value reads as `default`. It only colours the tag, so give the tag a word too
                 */
                tone?: 'success' | 'warning' | 'error' | 'default'
              }[]
            }
            /**
             * the form values this confirmation lists as old to new, one line each, so the person sees what a Save changes. Each entry names a field of the submitting Form and the words the person knows it by. The Form fills `from` (what the form opened with) and `to` (what is being saved) when it submits, and the dialog lists only the entries whose value changed. An action no Form submits has no form values, so lists nothing.
             */
            changes?: {
              /**
               * the Form field's name: the key the Form collects the value under
               */
              name: string
              /**
               * what the person calls the field, e.g. "Primary colour"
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
               * filled in by the Form, not authored: the value the form opened with; empty when the field had none
               */
              from?: string
              /**
               * filled in by the Form, not authored: the value being saved; empty when the field is now empty
               */
              to?: string
            }[]
            /**
             * at most eight answers of the submitting Form that this confirmation says in its own words, so a title or message can name what the person has just chosen ("Share with maria.verdi?"). Each entry fills one placeholder of the message that `titleKey` or `messageKey` names: the Form reads the answer as the person submits and hands it over as that placeholder's value; the sentence itself stays the catalog's. A name also written by hand in `titleParams` or `messageParams` is refused. A secret field is never read: the mask stands in its place. If an entry cannot be filled (the field is not in the Form, or it is a group, an object or a list of objects) nothing is filled and the dialog shows the literal `title` and `message`, which the chart always writes beside the keys. Read by the Form only.
             */
            fields?: {
              /**
               * the placeholder name in the message, e.g. `who` for `{who}`
               */
              param: string
              /**
               * the Form field whose answer fills it: the field's whole name as one key, else its path (`group.name`); a leaf, never a group
               */
              field: string
              /**
               * for a choice: `value` asks for the stored value (the const); absent, the option's title in the viewer's language
               */
              as?: 'value'
              /**
               * for a list: how many are named before `moreKey` says how many more (default 3)
               */
              maxItems?: number
              /**
               * for text: where it is cut with an ellipsis (default 80)
               */
              maxLength?: number
              /**
               * the catalog key of the message that names a list's rest, with `{head}` (also `{shown}`) and `{count}`; default `app.common.action-confirmation.list-more`
               */
              moreKey?: string
              /**
               * the catalog key of the word for an optional field left empty; default `app.common.action-confirmation.no-value` ("none")
               */
              emptyKey?: string
            }[]
            /**
             * asks the person to type a name before the OK button is enabled, so a destructive action cannot be confirmed by habit. The dialog shows an input labelled with the name to type; OK stays disabled until the typed text equals `value` exactly (surrounding spaces are ignored, capitals count). The dialog's own words come from the catalog, not from here. `value` may contain `${field}` placeholders, filled at click time from the row the action was fired on (Table and Listy rowActions) or from the submitting Form's values, so one action serves every row; a field that holds a list is said the way a person would ("a, b and c", "a, b, c and 4 more", "none"), never as JSON; the same `${field}` placeholders work in this confirmation's title, message, alert and OK label, and in the values of its `...Params`. If a placeholder in `value` cannot be filled, the action does not run and the person is told so: the gate is never dropped.
             */
            typeToConfirm?: {
              /**
               * the exact text the person must type, e.g. the object's name, or `${name}` to take it from the clicked row
               */
              value: string
              /**
               * optional: ask for the name only when a value of the row, or of the submitting Form, is one of these, e.g. `{"field": "replicas", "values": ["0"]}` for a form that also stops something. With any other value the dialog is the plain confirmation. If the field has no plain value the name is asked: the gate is only left out when the value is known.
               */
              when?: {
                /**
                 * the name of the field to look at
                 */
                field: string
                /**
                 * the values, as text, for which the name is asked
                 *
                 * @minItems 1
                 */
                values: [string, ...string[]]
              }
            }
            /**
             * the OK button's label: the verb the action performs, e.g. "Uninstall". The button is danger-styled when the write deletes, as without a confirmation
             */
            okLabel: string
            /**
             * the values for the placeholders of the message `okLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okLabelKey`; if the message needs a value that is not here, `okLabel` is shown.
             */
            okLabelParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `okLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okLabel` is shown, so keep writing it.
             */
            okLabelKey?: string
            /**
             * a line of text below the alert (below the message when there is no alert), e.g. what holds for what the alert does not list. Absent or empty: no line. It may carry `${field}` placeholders like the other words of the confirmation
             */
            note?: string
            /**
             * the values for the placeholders of the message `noteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noteKey`; if the message needs a value that is not here, `note` is shown.
             */
            noteParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `note`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `note` is shown, so keep writing it.
             */
            noteKey?: string
            /**
             * why the OK button cannot be used now. With text here the OK button stays locked, and says this text as its tooltip and to a screen reader; the same sentence is also drawn in the dialog, unless it already stands there (as the message, the alert's text or the note). Absent or empty: OK is usable. A locked OK without a reason cannot exist
             */
            okDisabledReason?: string
            /**
             * the values for the placeholders of the message `okDisabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okDisabledReasonKey`; if the message needs a value that is not here, `okDisabledReason` is shown.
             */
            okDisabledReasonParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `okDisabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okDisabledReason` is shown, so keep writing it.
             */
            okDisabledReasonKey?: string
          }
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
          /**
           * a message that will be displayed inside a toast in case of error
           */
          errorMessage?: string
          /**
           * the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it.
           */
          errorMessageKey?: string
          /**
           * the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown.
           */
          errorMessageParams?: {
            [k: string]: number | string
          }
          /**
           * what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change. For a `service` action the refusal is the service's own answer: `.response.message` and `.response.details.causes[]` are available to `when` and to the params, and the service's code is the start of the message (`in_use: …`), because `reason` can be shared by several codes.
           */
          errorMessageCases?: {
            /**
             * the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status.
             */
            status?: string
            /**
             * a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone.
             */
            when?: string
            /**
             * the i18n message key of the sentence to show, as `<area>.<widget>.<field>`.
             */
            key: string
            /**
             * the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives.
             */
            params?: {
              [k: string]: number | string
            }
            /**
             * the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`.
             */
            fallback?: string
          }[]
          /**
           * where a refusal's `details.causes[]` link to. A refusal can name what stands in the way, as the ordinary `{reason, field, message}` of a Kubernetes Status; for each cause whose `reason` has an entry here, the refusal shows it as a link to a page of the portal, with the cause's `message` as plain text beside it. A cause with no entry, or one that does not fit its entry, is shown as text. The action never guesses from the text.
           */
          causeLinks?: {
            /**
             * the `reason` of the cause this entry is for
             */
            reason: string
            /**
             * the portal page the cause links to: an absolute path of this portal (`/…`, never `//`), with `${part}` placeholders filled from `field` as `parts` and `split` say, each encoded as ONE path segment. Without `split` the whole `field` is the one placeholder `${field}`, which is what a name alone, or a full name that starts with a slash, uses.
             */
            path: string
            /**
             * the separator `field` is cut on, for a reason whose `field` has several parts (`/` for `namespace/name`). Omit it when `field` is one value.
             */
            split?: string
            /**
             * the names of the pieces `field` is cut into, in order, for the placeholders of `path`. `field` must give exactly this many pieces, or the cause is shown as text.
             */
            parts?: string[]
            /**
             * the text the cause shows in place of its `field`, as a sentence of its own ("Declared by ${name} in ${namespace}"). Write the pieces as placeholders: `${reason}`, and each name in `parts` (or `${field}` when there is no `split`). They are filled from the cause as plain text, never as markup. If one cannot be filled (the `field` does not cut into `parts`, or a piece is empty) the cause is shown as it would be without a `label`: its `field`, else its `reason`. With a `label` the service's own `message` is not repeated beside it. With `labelKey`, give `labelParams` the same placeholders (`{"name": "${name}"}`) for the catalog message's arguments.
             */
            label?: string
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
           * a message that will be displayed inside a toast in case of success
           */
          successMessage?: string
          /**
           * the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it.
           */
          successMessageKey?: string
          /**
           * the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown.
           */
          successMessageParams?: {
            [k: string]: number | string
          }
          /**
           * url to navigate to after successful execution. A `${…}` jq expression over the answer (the object the service answered is `.response`), e.g. `/groups/${.response.id}`, for a change that creates something and answers its id.
           */
          onSuccessNavigateTo?: string
          /**
           * extras the page's other widgets read, set from the answer once the write succeeded: key -> a `${…}` jq expression over the same input as `successMessage` (the object the server answered is `.response`, the request body is `.json`), or plain text kept as written. They live in this page's memory only: never in the address bar or the history, never stored, and they ride in the body of the sibling widgets' reads, not their URL. A value that is a string, number or boolean is kept as text; anything else is kept as its JSON text. Each value is cut at 512 characters and at most 16 keys are kept, so put a flag or a short message here and a long result in a stored object the sibling reads. A sibling reads them as `.<key>` in its `widgetDataTemplate` (snowplow merges extras into the top level of the template data, and a key the data already has wins over an extra of the same name, so choose names the page's RESTActions do not use); setting one reloads every widget on the page. `slice` and `error` are refused, and so is any name a RESTAction on the page uses as a stage name or `errorKey` (snowplow answers that read with a 400): give the keys a distinctive prefix, such as `probe` Leaving the page clears them all, and a Form's `clearExtrasOnEdit` clears chosen ones when a value is edited. Nothing is set when the write fails (see `onErrorSetExtras`). Applies to a single write: ignored with `ops` or `fanOutPath`
           */
          onSuccessSetExtras?: {
            [k: string]: string
          }
          /**
           * the same as `onSuccessSetExtras`, for a write the server refused: key -> a `${…}` jq expression over the error body as `.response` (and the request body as `.json`), or plain text. Lets a sibling widget show why a probe failed. A transport failure with no answer sets nothing. Applies to a single write: ignored with `ops` or `fanOutPath`
           */
          onErrorSetExtras?: {
            [k: string]: string
          }
        }[]
        /**
         * copy-to-clipboard actions: copy a value the page holds, with a toast that says so. Fire one from a Button (`clickActionId`) or a Table or Listy row action (`rowActions[].actionId`); nothing is sent to the server.
         */
        copy?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * type of copy action
           */
          type: 'copy'
          /**
           * the exact text to put on the clipboard (a manifest, a command, a URL, an id). Fill it from data like any widgetData field (widgetDataTemplate, forPath: actions.copy[0].text). On a row action it may carry `${field}` placeholders, filled from the row the action was fired on; a placeholder with no plain value (missing, or a list) copies nothing and says so, never a half-filled text.
           */
          text: string
          /**
           * what the toast says once the text is copied. Unset: "Copied to the clipboard."
           */
          successMessage?: string
          /**
           * the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it.
           */
          successMessageKey?: string
          /**
           * the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown.
           */
          successMessageParams?: {
            [k: string]: number | string
          }
        }[]
        /**
         * dismiss actions: close the drawer or dialog the button stands in, without writing anything. Fire one from a Button (`clickActionId`), typically the Close of a record drawer. Unsaved input in the drawer still asks first. Outside a drawer or dialog it does nothing, and is not an error.
         */
        dismiss?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * type of dismiss action
           */
          type: 'dismiss'
        }[]
        /**
         * refresh actions: read data again where it is shown, without reloading the page and without writing anything. Fire one from a Button (`clickActionId`), typically the Retry beside a read that failed. With `resourceRefId` it reads again the widget that ref points at, and the RESTAction its data comes from; without one, every widget of the page. What the person typed or opened stays as it was.
         */
        refresh?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * type of refresh action
           */
          type: 'refresh'
          /**
           * optional: the identifier of the button's own resourcesRefs entry naming the widget to read again (the widget whose read failed). A ref the button does not carry is reported as a missing ref and nothing is read. Omit it to read again every widget of the page.
           */
          resourceRefId?: string
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
        }[]
        /**
         * client-side navigation actions
         */
        navigate?: {
          /**
           * unique identifier for the action
           */
          id: string
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
          /**
           * the identifier of the route to navigate to
           */
          path?: string
          /**
           * go back one step in the app's own history, to the page the person came from; `path` is where it goes when there is none (the page was opened by a link or a bookmark), so give both
           */
          back?: boolean
          /**
           * the key of a field of the row this action is fired from whose WHOLE value is the destination: an external URL (a change request, a ticket) or a route the server built. Used in place of `path`, so a `${field}` placeholder is not read as an expression. Only an http(s) URL (opened in a new tab with `noopener noreferrer`) or an in-app route (starts with a single `/`) is followed; any other value (`javascript:`, `data:`, `//host`), an empty one, or an action fired from no row is refused with one sentence and goes nowhere. Wins over `path` when both are set.
           */
          pathValueKey?: string
          /**
           * query parameters added to the address when the person clicks: parameter name -> a message key of the catalog. Each value is the catalog text in the viewer's language, URL-encoded. A key the catalog does not have adds nothing to the address (the key's name is never shown as text). A parameter the `path` already carries keeps the `path`'s value. For an action that only names the words to hand on, such as a subject; not for data.
           */
          queryKeys?: {
            [k: string]: string
          }
          /**
           * the values for the placeholders of the messages `queryKeys` names, by query parameter name: `{"body": {"name": "orders", "state": "failed"}}` fills `{name}` and `{state}` of the message `queryKeys.body` names. Read only with `queryKeys`. One built-in value is always there and cannot be set here: `pageAddress`, the address of the page that is open (its origin and path, without the query and the fragment, which can hold filters and personal data). Use a code and an ICU `select` in the message to say a state in each language, and a `yes`/`no` value to leave a line out. The text is cut at a length that keeps the encoded address short, ending with an ellipsis.
           */
          queryMessageValues?: {
            [k: string]: {
              [k: string]: number | string
            }
          }
          /**
           * whether user confirmation is required before navigating
           */
          requireConfirmation?: boolean
          /**
           * type of navigation action
           */
          type: 'navigate'
        }[]
        /**
         * actions to open side drawer components
         */
        openDrawer?: {
          /**
           * unique identifier for the drawer action
           */
          id: string
          /**
           * type of drawer action
           */
          type: 'openDrawer'
          /**
           * the identifier of the k8s custom resource that should be represented
           */
          resourceRefId: string
          /**
           * whether user confirmation is required before opening
           */
          requireConfirmation?: boolean
          /**
           * drawer size to be displayed
           */
          size?: 'default' | 'large'
          /**
           * title shown in the drawer header. `${field}` placeholders are filled from the row the action was fired for (as in a confirmation's text), e.g. `Delete secrets · ${name}`; a placeholder the row has no value for is left out together with the separator before it.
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
           * optional, for a row action of a Table or List: the name of a field of the row that holds a catalog message KEY for the drawer title, so the title reads in the viewer's language in the row's own words (as a Listy item's `primaryTextKeyField` does). Where the row has no such field or the catalog has no entry for it, `title` is shown.
           */
          titleKeyField?: string
          /**
           * optional, with `titleKeyField`: the name of a field of the row holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`.
           */
          titleParamsField?: string
          /**
           * request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before.
           */
          extras?: {
            /**
             * the name of the row field (a column's valueKey) this extra takes its value from
             */
            [k: string]: string
          }
          /**
           * request extras whose VALUES the server wrote: for a Button, Card or any widget that is not a row of a Table or List and so has no row to take values from (use `extras` for a row). An object whose KEYS are the extras names the opened widgets read and whose VALUES are the text each takes, as written; fill it from the widget's own data with a `widgetDataTemplate` entry whose `forPath` is `actions.openDrawer[0].extrasValues.<key>` (or `openModal`), e.g. the name and namespace of the object the widget shows. They reach the opened widgets exactly like `extras` (the request of EVERY widget inside the drawer or modal, at the top level of its template data, so the same `spec.keyExtras` and key-naming rules apply), and win over `extras` of the same name. A value that is not text, or is empty, is left out, and at most 16 keys are kept, each cut at 512 characters; nothing is interpreted, so any characters are passed as they are. Without any value the widget opens exactly as before.
           */
          extrasValues?: {
            /**
             * the text this extra takes, as the server wrote it
             */
            [k: string]: string
          }
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
        }[]
        /**
         * actions to open modal dialog components
         */
        openModal?: {
          /**
           * unique identifier for the modal action
           */
          id: string
          /**
           * type of modal action
           */
          type: 'openModal'
          /**
           * the identifier of the k8s custom resource that should be represented
           */
          resourceRefId: string
          /**
           * whether user confirmation is required before opening
           */
          requireConfirmation?: boolean
          /**
           * title shown in the modal header. `${field}` placeholders are filled from the row the action was fired for (as in a confirmation's text), e.g. `Delete secrets · ${name}`; a placeholder the row has no value for is left out together with the separator before it.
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
           * request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before.
           */
          extras?: {
            /**
             * the name of the row field (a column's valueKey) this extra takes its value from
             */
            [k: string]: string
          }
          /**
           * request extras whose VALUES the server wrote: for a Button, Card or any widget that is not a row of a Table or List and so has no row to take values from (use `extras` for a row). An object whose KEYS are the extras names the opened widgets read and whose VALUES are the text each takes, as written; fill it from the widget's own data with a `widgetDataTemplate` entry whose `forPath` is `actions.openDrawer[0].extrasValues.<key>` (or `openModal`), e.g. the name and namespace of the object the widget shows. They reach the opened widgets exactly like `extras` (the request of EVERY widget inside the drawer or modal, at the top level of its template data, so the same `spec.keyExtras` and key-naming rules apply), and win over `extras` of the same name. A value that is not text, or is empty, is left out, and at most 16 keys are kept, each cut at 512 characters; nothing is interpreted, so any characters are passed as they are. Without any value the widget opens exactly as before.
           */
          extrasValues?: {
            /**
             * the text this extra takes, as the server wrote it
             */
            [k: string]: string
          }
          /**
           * Whether this action shows an in-flight indicator while it runs.
           */
          loading?: {
            /**
             * Show the in-flight indicator. Set false to run the action without one.
             */
            display: boolean
          }
          /**
           * the custom width of the value, which should be used by setting the 'custom' value inside the 'size' property
           */
          customWidth?: string
          /**
           * sets the Modal size, 'default' is 520px, 'large' is 80% of the screen width, 'fullscreen' is 100% of the screen width, 'custom' should be used with the 'customWidth' property
           */
          size?: 'default' | 'large' | 'fullscreen' | 'custom'
        }[]
      }
      /**
       * antd Button color (pair with `variant`). NOTE: these are antd's OWN presets, not the Krateo palette — `default`/`primary`/`danger` are not colours at all, and `green`/`blue`/`red`/`orange` render antd's shades, NOT the brand ones a Table column or a Tag would give for the same name. Krateo palette names (`darkBlue`, `gray`, `violet`) are not valid here.
       */
      color?:
        | 'default'
        | 'primary'
        | 'danger'
        | 'blue'
        | 'purple'
        | 'cyan'
        | 'green'
        | 'magenta'
        | 'pink'
        | 'red'
        | 'orange'
        | 'yellow'
        | 'volcano'
        | 'geekblue'
        | 'lime'
        | 'gold'
      /**
       * antd Button variant (pair with `color`)
       */
      variant?: 'outlined' | 'dashed' | 'solid' | 'filled' | 'text' | 'link'
      /**
       * antd Button danger. Design rule C26: set it on a button that DELETES content (Delete, Remove, Discard)
       */
      danger?: boolean
      /**
       * Krateo button role, not an antd prop (design rules C26, A4). `dismiss`: the button closes or backs out without deleting anything (Cancel, Close) and is drawn as the neutral default outline; `type`, `color`, `variant` and `danger` are ignored. A button that deletes content uses `danger` instead. `agentiko`: the button opens the Agentiko agent with a seeded prompt (a `?ask=` link; label it `Ask Agentiko →`) and is drawn filled with the Agentiko gradient and mark, or outlined with a lock when the agent is not licensed; `type`, `color`, `variant`, `danger`, `ghost` and `icon` are ignored, except that `type: default` draws it as a secondary, outlined prompt (a starter question beside a page's one primary action) with the mark and the same lock
       */
      intent?: 'dismiss' | 'agentiko'
      /**
       * antd Button disabled
       */
      disabled?: boolean
      /**
       * the tab keys of the page's Tabs widget on which this control is disabled: while the open tab is one of them (matched by its stable `key`, else its label, case-insensitive) the control is drawn disabled, and enabled on every other tab. Client-side: the open tab is read from the page, so switching tabs changes nothing in the data and refetches nothing. Use it for a control that sits above the Tabs and has no effect on some of them (a time range over a tab that shows the current state). Say why with `disabledOnTabsReason`.
       */
      disabledOnTabs?: string[]
      /**
       * why the control is disabled on a tab listed in `disabledOnTabs`, one plain sentence ("The range does not apply to Components"). Drawn on hover and focus beside the control while it is disabled that way.
       */
      disabledOnTabsReason?: string
      /**
       * the i18n message key for `disabledOnTabsReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `disabledOnTabsReason` is shown, so keep writing it.
       */
      disabledOnTabsReasonKey?: string
      /**
       * the values for the placeholders of the message `disabledOnTabsReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `disabledOnTabsReasonKey`; if the message needs a value that is not here, `disabledOnTabsReason` is shown.
       */
      disabledOnTabsReasonParams?: {
        [k: string]: number | string
      }
      /**
       * why the button cannot be used, one plain sentence ("You need edit access to scale this"). Shown only while `disabled` is true: it is drawn on hover and focus beside the button, read as the button's description (a disabled button is a tab stop for that), and takes the place of `tooltip` meanwhile. Build `disabled` and this from data (widgetDataTemplate) so a person who may not act sees the control and the reason instead of a refusal after the click.
       */
      disabledReason?: string
      /**
       * the i18n message key for `disabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `disabledReason` is shown, so keep writing it.
       */
      disabledReasonKey?: string
      /**
       * the values for the placeholders of the message `disabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `disabledReasonKey`; if the message needs a value that is not here, `disabledReason` is shown.
       */
      disabledReasonParams?: {
        [k: string]: number | string
      }
      /**
       * antd Button block (full width)
       */
      block?: boolean
      /**
       * antd Button ghost
       */
      ghost?: boolean
      /**
       * the label of the button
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
       * WCAG accessible name for icon-only buttons (no visible label). When the button renders only an icon, the browser needs a text alternative for screen readers. Provide a short human-readable description (e.g. "Delete", "Refresh"). Falls back to the action id when omitted.
       */
      ariaLabel?: string
      /**
       * the values for the placeholders of the message `ariaLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `ariaLabelKey`; if the message needs a value that is not here, `ariaLabel` is shown.
       */
      ariaLabelParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `ariaLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `ariaLabel` is shown, so keep writing it.
       */
      ariaLabelKey?: string
      /**
       * the icon of the button (font awesome icon name eg: `fa-inbox`)
       */
      icon?: string
      /**
       * palette color name (e.g. green / orange / red / cyan) applied to the icon independently of the button color — e.g. a leading fa-circle status dot on a filter chip
       */
      iconColor?: string
      /**
       * the shape of the button
       */
      shape?: 'default' | 'circle' | 'round'
      /**
       * the size of the button
       */
      size?: 'small' | 'middle' | 'large'
      /**
       * the visual style of the button
       */
      type?: 'default' | 'text' | 'link' | 'primary' | 'dashed'
      /**
       * a short note shown on hover and focus, and read as the button's description. Its main use is a disabled button, to say why it cannot be used ("Personalization isn't enabled on this installation"): a disabled control gets no hover of its own, so the note rides on a wrapper that keeps it.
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
      /**
       * makes the button the way back to a form's browser drafts (a form with a Save draft button keeps them in this browser only): its label says how many there are, and it is not drawn while there are none. Clicking runs `clickActionId` as ever, which opens the form, and the form restores its draft. Counted client-side from this browser's storage; storage that cannot be read counts 0. Absent: the button is drawn with `label` as always.
       */
      drafts?: {
        /**
         * the form's owner (its `initialValues.__owner`): a draft whose key begins with it is counted
         */
        owner: string
        /**
         * the label in English, an ICU message with `{count}`, e.g. `Your drafts ({count})`: shown when the catalog has no entry for `catalogKey`
         */
        label: string
        /**
         * the i18n message key holding the same ICU message in every language, as `<area>.<widget>.<field>`; the viewer's language, else English, else `label`
         */
        catalogKey?: string
      }
      /**
       * the id of the action to be executed when the button is clicked
       */
      clickActionId: string
      /**
       * the id of a READ action (a GET) that runs once, when the button first appears on the page, without a click (fetching something the page should know, for example). A write never runs on mount, with `confirmAgentOnly` or anything else: a page is reached by a link, and a link must not be able to change the cluster. An action that is not a GET, that sets `requireConfirmation`, or whose ref cannot be resolved is not run and is logged. A button with this field and no `label` and no `icon` draws nothing. `clickActionId` is still required: give it the same id
       */
      mountActionId?: string
    }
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
  }
}
