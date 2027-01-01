export interface Form {
  /**
   * widget version
   */
  version: string
  /**
   * name of the k8s Custom Resource
   */
  kind: string
  /**
   * The widget's contract: its own data, an optional binding to a RESTAction, the resources it references, and any templated overrides.
   */
  spec: {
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
       * the actions of the widget
       */
      actions?: {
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
       * the resource plurals this container may hold as children. Typed loosely on purpose — the per-widget enums drifted and enforced nothing; containment is checked by the chart lint (design rule X5) against the real widget registry.
       */
      allowedResources?: string[]
      /**
       * Configuration for the Autocomplete form fields. The field options could be configured using enum values coming from the schema or via an API call made using a RESTAction which sould be defined below. The RESTActions shuold contain a `status` field, which is an array of object with the `{ label, value }` format.
       */
      autocomplete?: {
        /**
         * parameter to be added to the RESTAction call
         */
        extra?: {
          /**
           * the key of the additional parameter
           */
          key: string
        }
        /**
         * the name of the autocomplete field
         */
        name: string
        /**
         * the identifier of the RESTAction that should be called to retrieve autocomplete data
         */
        resourceRefId?: string
        /**
         * true: only a listed value is accepted (a select); false: the list suggests and typed text is kept. Default false (the previous frontend rendered autocomplete fields as an autocomplete)
         */
        closed?: boolean
        /**
         * with `extra`: the typed text is sent once it has this many characters. Default 2
         */
        minChars?: number
        /**
         * `manual`: a closed field whose options cannot be loaded (the RESTAction fails, or answers an empty list) takes a typed value instead of blocking the form
         */
        fallback?: 'manual'
      }[]
      /**
       * custom labels and icons for form buttons
       */
      buttonConfig?: {
        /**
         * resourceRefIds of widgets (e.g. Buttons) drawn in the action bar, left of the secondary and primary buttons, in this order. Each one is a nested widget with its own actions, permissions and loading state: the form does not submit for it, and it does not read or pass the form's values (a page that needs the form's state uses extras and routes). Each id is resolved through the form's own `resourcesRefs`; an id that names no ref, or a ref the caller is not allowed to read, is left out, and the bar is then as it would be without it. Use it for a further action beside Submit, such as a read that checks the state again
         */
        extraRefIds?: string[]
        /**
         * primary button configuration
         */
        primary?: {
          /**
           * text label for primary button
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
           * icon name for primary button
           */
          icon?: string
          /**
           * when true, the primary (submit) button is drawn as antd's danger button: for a form whose submit is destructive (Reject, Delete). It marks the button only: it asks nothing and blocks nothing (a typed confirmation, `typedConfirmation`, is the way to ask). Absent or false: the button is drawn as before, danger-styled only by `typedConfirmation`
           */
          danger?: boolean
          /**
           * when true, the primary button spans the whole action bar (antd Button `block`), with any other button stacked above it
           */
          block?: boolean
          /**
           * antd Button `size` of the primary button
           */
          size?: 'small' | 'middle' | 'large'
        }
        /**
         * secondary button configuration
         */
        secondary?: {
          /**
           * text label for secondary button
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
           * icon name for secondary button
           */
          icon?: string
          /**
           * when set, the secondary button is a Cancel that navigates to this route (SPA) instead of resetting the form
           */
          navigateTo?: string
          /**
           * when true, the secondary button is a Cancel that goes back one step in the app's own history, to where the person started (a dashboard, an alert, a blueprint page, the page whose header opened a picker). With no step back inside the app (a deep link from an email or another site, a direct page load) it goes to `navigateTo` instead; with neither it resets the form as it does without this. Opening or closing a drawer or dialog is not a history step.
           */
          navigateBack?: boolean
          /**
           * when true and the form is shown in a dialog (a Modal opened by an openModal action), the secondary button is a Cancel that closes that dialog instead of resetting the form; with no `label` it reads Cancel. Ignored outside a dialog, where the button resets as usual.
           */
          closesDialog?: boolean
          /**
           * when true, the secondary button (Reset, or the Cancel of `navigateTo`) is not shown
           */
          hidden?: boolean
        }
        /**
         * draft button configuration — only rendered when widgetData.draftActionId is also set; clicking it persists the current (un-validated) field values via that action
         */
        draft?: {
          /**
           * text label for draft button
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
           * icon name for draft button
           */
          icon?: string
        }
        /**
         * Configure-step button label when reviewBeforeSubmit is set (the button that opens the in-place Review; default 'Review →')
         */
        review?: {
          /**
           * text label for the Review button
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
        }
        /**
         * Review-step back button label when reviewBeforeSubmit is set (returns to editing; default '← Back to edit')
         */
        reviewBack?: {
          /**
           * text label for the back-to-edit button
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
        }
      }
      /**
       * boolean fields drawn as a Checkbox whose text is the field's label (its schema `title`, else its key), where a boolean is otherwise a Switch. The label is plain text; one phrase of it can be a link. A REQUIRED checkbox must be ticked to submit
       */
      checkboxes?: {
        /**
         * the dotted path of a boolean field; an entry naming any other field is ignored
         */
        name: string
        /**
         * one link in the label: the first occurrence of `text` in the label becomes a link to `href`, opened in a new tab (when `text` is not in the label, the link follows it)
         */
        link?: {
          /**
           * the phrase of the label that is the link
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
           * the phrase per locale, for a link whose phrase an installation gives verbatim in each language (`{"en": "privacy policy", "it": "informativa sulla privacy"}`). The viewer's locale picks the entry, else `en`, else `text`. Not read beside a `textKey`.
           */
          textLocales?: {
            [k: string]: string
          }
          /**
           * an http(s) or mailto URL, or a path on the portal (`/…`), with no whitespace or control characters; any other is not drawn as a link
           */
          href: string
        }
        /**
         * the message under a required checkbox left unticked
         */
        requiredMessage?: string
        /**
         * the values for the placeholders of the message `requiredMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `requiredMessageKey`; if the message needs a value that is not here, `requiredMessage` is shown.
         */
        requiredMessageParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `requiredMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `requiredMessage` is shown, so keep writing it.
         */
        requiredMessageKey?: string
        /**
         * `true`: no "(optional)" after this checkbox when it is optional and the form has `requiredMark: optional` — for a box whose sentence already says it is a choice. A required checkbox is unaffected
         */
        hideOptionalMark?: boolean
        /**
         * the `name` of one of this form's `sourcePicks`: the checkbox's text comes from the entry that pick chose (a text up to 300 characters with no line break is the label itself; a longer one, or one with a line break, stands open above the box in its own scroll area, and the label is a neutral sentence). While the pick's block is missing from the source the checkbox is drawn as written here, unchanged; while the block is there but has no list for the pick, the thing is not offered and the field is left out of the form (only a top-level field can be left out).
         */
        fromPick?: string
        /**
         * with `fromPick`: the link that goes with the picked text, on its own line under it (the plain `link` stays for a label as written). `from` names the field of the chosen entry that holds its address, so the text and the address always come from the SAME entry, in the same language; only an https address is drawn as a link, and a field that is there but is not https draws none. When the entry has no such field, `href` is the address; with neither there is no link.
         */
        sourceLink?: {
          /**
           * the words of the link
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
           * the words per locale, for a link whose words an installation gives verbatim in each language (`{"en": "Read the privacy notice", "it": "Leggi l’informativa sulla privacy"}`). The viewer's locale picks the entry, else `en`, else `text`. Not read beside a `textKey`.
           */
          textLocales?: {
            [k: string]: string
          }
          /**
           * the field of the chosen entry that holds the link's address
           */
          from?: string
          /**
           * the address to use when the chosen entry has no `from` field
           */
          href?: string
        }
        /**
         * an antd Result shown INSTEAD of the form when this checkbox, as it is finally drawn, has no link: no `link` with an address and a phrase, and (when the text comes from a `sourcePicks` entry with a `sourceLink`) no https address from the chosen entry or from `href`. It is decided after the `publicSource` was read: while the source is loading, or could not be read, the form is as it is without it (the reason and Try again stand in the place of a text that was not given). Use it where a tick only means something with the notice it refers to, so a form with nothing to link to is not offered at all. A response's Result, when there is one, wins. It has no response to interpolate, so `{body.<dotted>}`, `{value}` and `{retryAfter}` are left as written. Its actions work as in `responses[].result`
         */
        withoutLinkResult?: {
          /**
           * antd Result `status`
           */
          status: 'success' | 'info' | 'warning' | 'error'
          /**
           * antd Result `title`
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
           * antd Result `subTitle`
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
           * an icon name, as buttonConfig takes them (e.g. `fa-envelope`), in place of the status icon
           */
          icon?: string
          /**
           * the Result's actions, in order
           */
          extra?: {
            /**
             * `button`: an antd primary Button; `link`: a plain link, after `text`; `reopen`: a button that brings the form back with the values the person entered kept (e.g. "Use a different email"; with `clear` it comes back at its initial values), taking no `href`
             */
            kind: 'button' | 'link' | 'reopen'
            /**
             * only for `reopen`: the form comes back at its initial values (what was typed and every tick are cleared) instead of keeping what the person entered; absent or false keeps them. Use it when what was entered belongs to the answer just given (a consent given for one email address)
             */
            clear?: boolean
            /**
             * the button's or the link's text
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
             * an http(s) or mailto URL, or a path on the portal (`/…`, opened inside the app), with no whitespace or control characters; any other drops this action
             */
            href?: string
            /**
             * plain text before a `link`, e.g. `Already have an account?`
             */
            text?: string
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
          }[]
          /**
           * widgets drawn INSIDE this Result, under its text and above its actions, by `resourceRefId` among the Form's `resourcesRefs` (the way a Card's `items` name its children): a follow-up that belongs to this outcome and no other, e.g. a "get a new link" form inside an expired-link Result. Which Result shows is already decided by the response (or the check, or the missing extras) that carries it, so the children appear only with it. A child that is a Form posts its own submit. A reference no `resourcesRefs` entry resolves is shown as a missing part, as in every container; one the caller may not read draws nothing. Absent: the Result is what it always was
           */
          items?: {
            /**
             * the id of the `resourcesRefs` entry for the widget to draw
             */
            resourceRefId: string
          }[]
        }
      }[]
      /**
       * Configuration for the form fields who are dependent from other form fields. The field options are set via an API call made using a RESTAction which sould be defined below. The RESTActions shuold contain a `status` field, which is an array of object with the `{ label, value }` format.
       */
      dependencies?: {
        /**
         * the field on which this field depends on
         */
        dependsOn: {
          /**
           * the name of the field on which this field depends on
           */
          name: string
        }
        /**
         * parameter to be added to the RESTAction call
         */
        extra: {
          /**
           * the key of the additional parameter
           */
          key: string
        }
        /**
         * the name of the autocomplete field
         */
        name: string
        /**
         * the identifier of the RESTAction that should be called to retrieve dependency data
         */
        resourceRefId: string
        /**
         * true: only a listed value is accepted (a select); false: the list suggests and typed text is kept. Default true (the previous frontend rendered dependent fields as a select)
         */
        closed?: boolean
        /**
         * `manual`: a closed field whose options cannot be loaded (the RESTAction fails, or answers an empty list) takes a typed value instead of blocking the form
         */
        fallback?: 'manual'
      }[]
      /**
       * antd Form disabled (disables all fields)
       */
      disabled?: boolean
      /**
       * Configuration for the form fields whose displaying is dependent from other form fields.
       */
      displayingDependencies?: {
        /**
         * the name of the field
         */
        name: string
        /**
         * the field on which this field depends on
         */
        dependsOn: {
          /**
           * the name of the field on which this field depends on
           */
          name: string
          /**
           * `notEmpty` (default) indicates that the current field is displayed if the dependency field has a non-empty value. `value` indicates that the current field is displayed only when the dependency field matches a specific value.
           */
          conditionType: 'notEmpty' | 'value'
          /**
           * Expected value used when `type = value`.
           */
          value?: {
            /**
             * Expected dependency value type.
             */
            type: 'string' | 'integer' | 'boolean' | 'array' | 'option' | 'null'
            /**
             * Value if type = string
             */
            stringValue?: string
            /**
             * Value if type = integer
             */
            integerValue?: number
            /**
             * Value if type = boolean
             */
            booleanValue?: boolean
            /**
             * Value if type = array
             */
            arrayValue?: string[]
            /**
             * Value if type = option: includes a single value or a { label, value } object
             */
            optionValue?: {
              /**
               * Label of the option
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
               * Value of the option. A number or a boolean is compared with type integer or boolean.
               */
              value: string
            }
          }
        }
      }[]
      /**
       * optional id of an action fired by a 'Save draft' button that captures the CURRENT field values WITHOUT running form validation (so an incomplete form can be persisted). Pair with buttonConfig.draft to show the button.
       */
      draftActionId?: string
      /**
       * fields checked against a same-origin endpoint as they are typed: after typing pauses and on blur, the field's value (with `bodyExtras`) is POSTed as JSON and the answer becomes the field's validation status and message. A newer value aborts the check in flight; an answer for an old value is never applied. An empty value, or one failing the field's own rules, is not checked. While a check runs the field shows antd's validating spinner, and a submit waits for that answer
       */
      fieldChecks?: {
        /**
         * the dotted path of the field to check (a text-like field: not a boolean, object or list)
         */
        name: string
        /**
         * the same-origin path to POST JSON to. Sent through the page transport's allow-listed post: the path must be under one of the installation's PUBLIC_POST_PATHS, and no credential is ever sent (public page or signed in). Any other path is refused unsent
         */
        path: string
        /**
         * the body key the value is sent under; the last segment of `name` when absent
         */
        bodyKey?: string
        /**
         * body key → the name of one of the page's fragment extras (the keys its root declares in `krateo.io/fragment-keys`), e.g. `{ submission: s, token: t }`: those values are sent in the request BODY, never in a URL, and never enter the form. A key the page was not opened with is left out
         */
        bodyExtras?: {
          [k: string]: string
        }
        /**
         * how long typing must pause before the check is sent, in milliseconds; 500 when absent. Blur sends it at once
         */
        debounceMs?: number
        /**
         * the client timeout in milliseconds; 10000 when absent. A timeout is `otherwise`. Leave room for an endpoint that holds its answer
         */
        timeoutMs?: number
        /**
         * what each answer means for the field, tried in order (first match wins)
         */
        answers?: {
          /**
           * which answers this entry is for. Every condition given must hold; one left out matches anything. Entries are tried in order and the first match wins. An entry with no `when` matches every answer (entries after it are never reached). A request that got no answer (a network error, the client timeout) matches no entry: it is `otherwise`
           */
          when?: {
            /**
             * HTTP statuses, e.g. [429]
             */
            status?: number[]
            /**
             * a dotted path into the JSON response body, e.g. `status`; the entry matches only when that field is a string listed in `equals`
             */
            bodyField?: string
            /**
             * the values `bodyField` may hold for this entry to match
             */
            equals?: string[]
          }
          /**
           * the field's validation status for this answer (`warning` when absent). `error` blocks submitting, `warning` does not; `success` shows `message` as the field's help
           */
          validateStatus?: 'success' | 'warning' | 'error'
          /**
           * the message under the field; may name `{value}` (the checked value), `{body.<dotted>}` and `{retryAfter}`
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
          /**
           * the message instead of `message` when the answer carries a Retry-After of a positive number of seconds; `{retryAfter}` is that wait ("30 seconds", or whole minutes above 60: "2 minutes"), stated once, with no countdown
           */
          retryAfterMessage?: string
          /**
           * the values for the placeholders of the message `retryAfterMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `retryAfterMessageKey`; if the message needs a value that is not here, `retryAfterMessage` is shown.
           */
          retryAfterMessageParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `retryAfterMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `retryAfterMessage` is shown, so keep writing it.
           */
          retryAfterMessageKey?: string
          /**
           * a dotted path into the response body naming a rule, e.g. `rule`; its `ruleMessages` entry replaces `message`
           */
          ruleFrom?: string
          /**
           * rule → message, for `ruleFrom`
           */
          ruleMessages?: {
            [k: string]: string
          }
          /**
           * an antd Result that REPLACES the form (and its buttons). Its strings may name `{body.<dotted>}` (a value from the response, e.g. `{body.username}`), `{value}` (a checked field's value) and `{retryAfter}`; they are plain text, never markup
           */
          result?: {
            /**
             * antd Result `status`
             */
            status: 'success' | 'info' | 'warning' | 'error'
            /**
             * antd Result `title`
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
             * antd Result `subTitle`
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
             * an icon name, as buttonConfig takes them (e.g. `fa-envelope`), in place of the status icon
             */
            icon?: string
            /**
             * the Result's actions, in order
             */
            extra?: {
              /**
               * `button`: an antd primary Button; `link`: a plain link, after `text`; `reopen`: a button that brings the form back with the values the person entered kept (e.g. "Use a different email"; with `clear` it comes back at its initial values), taking no `href`
               */
              kind: 'button' | 'link' | 'reopen'
              /**
               * only for `reopen`: the form comes back at its initial values (what was typed and every tick are cleared) instead of keeping what the person entered; absent or false keeps them. Use it when what was entered belongs to the answer just given (a consent given for one email address)
               */
              clear?: boolean
              /**
               * the button's or the link's text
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
               * an http(s) or mailto URL, or a path on the portal (`/…`, opened inside the app), with no whitespace or control characters; any other drops this action
               */
              href?: string
              /**
               * plain text before a `link`, e.g. `Already have an account?`
               */
              text?: string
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
            }[]
            /**
             * widgets drawn INSIDE this Result, under its text and above its actions, by `resourceRefId` among the Form's `resourcesRefs` (the way a Card's `items` name its children): a follow-up that belongs to this outcome and no other, e.g. a "get a new link" form inside an expired-link Result. Which Result shows is already decided by the response (or the check, or the missing extras) that carries it, so the children appear only with it. A child that is a Form posts its own submit. A reference no `resourcesRefs` entry resolves is shown as a missing part, as in every container; one the caller may not read draws nothing. Absent: the Result is what it always was
             */
            items?: {
              /**
               * the id of the `resourcesRefs` entry for the widget to draw
               */
              resourceRefId: string
            }[]
          }
        }[]
        /**
         * the answer for anything no entry matched, a network error and the timeout; when absent, a warning "We couldn't check this right now."
         */
        otherwise?: {
          /**
           * which answers this entry is for. Every condition given must hold; one left out matches anything. Entries are tried in order and the first match wins. An entry with no `when` matches every answer (entries after it are never reached). A request that got no answer (a network error, the client timeout) matches no entry: it is `otherwise`
           */
          when?: {
            /**
             * HTTP statuses, e.g. [429]
             */
            status?: number[]
            /**
             * a dotted path into the JSON response body, e.g. `status`; the entry matches only when that field is a string listed in `equals`
             */
            bodyField?: string
            /**
             * the values `bodyField` may hold for this entry to match
             */
            equals?: string[]
          }
          /**
           * the field's validation status for this answer (`warning` when absent). `error` blocks submitting, `warning` does not; `success` shows `message` as the field's help
           */
          validateStatus?: 'success' | 'warning' | 'error'
          /**
           * the message under the field; may name `{value}` (the checked value), `{body.<dotted>}` and `{retryAfter}`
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
          /**
           * the message instead of `message` when the answer carries a Retry-After of a positive number of seconds; `{retryAfter}` is that wait ("30 seconds", or whole minutes above 60: "2 minutes"), stated once, with no countdown
           */
          retryAfterMessage?: string
          /**
           * the values for the placeholders of the message `retryAfterMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `retryAfterMessageKey`; if the message needs a value that is not here, `retryAfterMessage` is shown.
           */
          retryAfterMessageParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `retryAfterMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `retryAfterMessage` is shown, so keep writing it.
           */
          retryAfterMessageKey?: string
          /**
           * a dotted path into the response body naming a rule, e.g. `rule`; its `ruleMessages` entry replaces `message`
           */
          ruleFrom?: string
          /**
           * rule → message, for `ruleFrom`
           */
          ruleMessages?: {
            [k: string]: string
          }
          /**
           * an antd Result that REPLACES the form (and its buttons). Its strings may name `{body.<dotted>}` (a value from the response, e.g. `{body.username}`), `{value}` (a checked field's value) and `{retryAfter}`; they are plain text, never markup
           */
          result?: {
            /**
             * antd Result `status`
             */
            status: 'success' | 'info' | 'warning' | 'error'
            /**
             * antd Result `title`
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
             * antd Result `subTitle`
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
             * an icon name, as buttonConfig takes them (e.g. `fa-envelope`), in place of the status icon
             */
            icon?: string
            /**
             * the Result's actions, in order
             */
            extra?: {
              /**
               * `button`: an antd primary Button; `link`: a plain link, after `text`; `reopen`: a button that brings the form back with the values the person entered kept (e.g. "Use a different email"; with `clear` it comes back at its initial values), taking no `href`
               */
              kind: 'button' | 'link' | 'reopen'
              /**
               * only for `reopen`: the form comes back at its initial values (what was typed and every tick are cleared) instead of keeping what the person entered; absent or false keeps them. Use it when what was entered belongs to the answer just given (a consent given for one email address)
               */
              clear?: boolean
              /**
               * the button's or the link's text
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
               * an http(s) or mailto URL, or a path on the portal (`/…`, opened inside the app), with no whitespace or control characters; any other drops this action
               */
              href?: string
              /**
               * plain text before a `link`, e.g. `Already have an account?`
               */
              text?: string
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
            }[]
            /**
             * widgets drawn INSIDE this Result, under its text and above its actions, by `resourceRefId` among the Form's `resourcesRefs` (the way a Card's `items` name its children): a follow-up that belongs to this outcome and no other, e.g. a "get a new link" form inside an expired-link Result. Which Result shows is already decided by the response (or the check, or the missing extras) that carries it, so the children appear only with it. A child that is a Form posts its own submit. A reference no `resourcesRefs` entry resolves is shown as a missing part, as in every container; one the caller may not read draws nothing. Absent: the Result is what it always was
             */
            items?: {
              /**
               * the id of the `resourcesRefs` entry for the widget to draw
               */
              resourceRefId: string
            }[]
          }
        }
      }[]
      /**
       * help text shown UNDER a field's input (antd Form.Item `extra`), where it stays in view while a validation message shows above it. Plain text
       */
      fieldHelp?: {
        /**
         * the dotted path of a field (not an object or a list)
         */
        name: string
        /**
         * the help text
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
      }[]
      /**
       * a field's input: its placeholder, its HTML input type, its autocomplete token, and whether the browser spell-checks and capitalises it. `placeholder` applies to a text Input, a TextArea and a Select (in place of "Select…"); `type` to a text Input; `autoComplete`, `spellCheck` and `autoCapitalize` to a text Input and a TextArea. An entry naming a group, a list, a boolean or a number is ignored, and so is a secret field's, except for `generate` and `confirm`, which apply to a secret field only
       */
      fieldInputs?: {
        /**
         * the input's `autocapitalize` attribute: how a phone's keyboard capitalises what is typed. `none` for a username or a code
         */
        autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters'
        /**
         * the input's `autocomplete` attribute: one autofill field name of the HTML standard (https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill), or `on` / `off`. Credential and payment tokens are not offered: a secret field has its own
         */
        autoComplete?:
          | 'off'
          | 'on'
          | 'name'
          | 'honorific-prefix'
          | 'given-name'
          | 'additional-name'
          | 'family-name'
          | 'honorific-suffix'
          | 'nickname'
          | 'username'
          | 'organization-title'
          | 'organization'
          | 'street-address'
          | 'address-line1'
          | 'address-line2'
          | 'address-line3'
          | 'address-level4'
          | 'address-level3'
          | 'address-level2'
          | 'address-level1'
          | 'country'
          | 'country-name'
          | 'postal-code'
          | 'language'
          | 'bday'
          | 'bday-day'
          | 'bday-month'
          | 'bday-year'
          | 'sex'
          | 'url'
          | 'photo'
          | 'email'
          | 'impp'
          | 'tel'
          | 'tel-country-code'
          | 'tel-national'
          | 'tel-area-code'
          | 'tel-local'
          | 'tel-extension'
        /**
         * the dotted path of a field
         */
        name: string
        /**
         * the text the empty control shows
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
         * for a password field (a secret: `format: password` or `writeOnly`) only: a Generate button beside the field fills it with a random 20-character password (no characters that are easily misread) from the browser's crypto source and shows it, so it can be read out before it is hidden again. The password stays a secret of the form. Ignored for any other field
         */
        generate?: boolean
        /**
         * for a password field (a secret: `format: password` or `writeOnly`) only: a second field, "Confirm password", under the first. The two must match before the form submits; what is typed in the second is never a value of the form, so it is not submitted, saved in a draft or shown in the review. A generated password fills both. Ignored for any other field
         */
        confirm?: boolean
        /**
         * the input's `spellcheck` attribute. `false` for a username, a code or a name the browser would mark as misspelt
         */
        spellCheck?: boolean
        /**
         * the text Input's HTML type: the keyboard a phone shows and what the browser offers to fill. The form's own rules still validate the value: with a `type`, the form turns off the browser's constraint validation (`novalidate`), so its errors show under the field like every other
         */
        type?: 'text' | 'email' | 'tel' | 'url'
      }[]
      /**
       * rows that override how the form pairs its fields. Short sibling fields (a string, a number, a boolean or a short list of options, with a brief title and description) share a row automatically, two to a row, name beside namespace and CPU beside memory; a text area, a list, a map and an object always take the full width. Each entry is one row: `fields` lists dotted paths, two or three fields to put side by side, or one to keep alone on a full-width row. A row sits where its first field stands in the schema and brings its other fields to it; a field belongs to the first entry that names it; the fields of a row must be siblings in the same required or optional part of their object. A name that is no field is ignored. Without `fieldLayout` the automatic pairing applies
       */
      fieldLayout?: {
        /**
         * the dotted paths of the fields on this row, in the order they are shown: one for a full-width row, two or three to pair them
         *
         * @minItems 1
         * @maxItems 3
         */
        fields: [string] | [string, string] | [string, string, string]
      }[]
      /**
       * a line of secondary text under the action bar, outside the pinned strip: what the buttons will do or what happens after (e.g. "We never share your email."). Plain text. Absent: nothing under the buttons
       */
      footerNotice?: string
      /**
       * the i18n message key for `footerNotice`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `footerNotice` is shown, so keep writing it.
       */
      footerNoticeKey?: string
      /**
       * the values for the placeholders of the message `footerNoticeKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `footerNoticeKey`; if the message needs a value that is not here, `footerNotice` is shown.
       */
      footerNoticeParams?: {
        [k: string]: number | string
      }
      /**
       * which fields of a schema form show antd's validation feedback icons. Absent: required fields. `rules`: every field with a validation rule, required or optional (an optional field shows the success icon only once it holds a value). `none`: no field, a `fieldChecks` field included
       */
      hasFeedback?: 'rules' | 'none'
      /**
       * optional object with initial values for form fields. Keys should match form field names (supports nested objects). These values override schema defaults.
       */
      initialValues?: Record<string, unknown>
      /**
       * resourceRefIds of form-control widgets (Input, Select, Switch, …) to compose inside the Form. Composable mode — an alternative to the schema/stringSchema generator.
       */
      items?: {
        /**
         * the identifier of the form-control widget to render
         */
        resourceRefId: string
      }[]
      /**
       * antd Form layout
       */
      layout?: 'horizontal' | 'vertical' | 'inline'
      /**
       * a message shown above the fields of a schema form (e.g. the blueprint formdef's note that the form was built from the CRD)
       */
      notice?: string
      /**
       * the values for the placeholders of the message `noticeKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noticeKey`; if the message needs a value that is not here, `notice` is shown.
       */
      noticeParams?: {
        [k: string]: number | string
      }
      /**
       * the i18n message key for `notice`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `notice` is shown, so keep writing it.
       */
      noticeKey?: string
      /**
       * how `notice` is drawn: `alert` (absent), an info Alert; `text`, a line of secondary text. Either goes with the form when a Result replaces it
       */
      noticeVariant?: 'alert' | 'text'
      /**
       * notices shown above the fields of a schema form, after `notice`: each an Alert with a title, optional paragraphs, and optional details text in a collapsed Details section (e.g. the blueprint form's note that its inputs were inferred from the chart's default values, with the provider's condition message as the details)
       */
      notices?: {
        /**
         * paragraphs under the title, in order
         */
        description?: string[]
        /**
         * paragraphs under the title, after `description`'s, each translatable (`description` is a list of plain strings, which cannot carry a catalog key): use this where the notice is shown in more than one language
         */
        paragraphs?: {
          /**
           * the paragraph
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
        }[]
        /**
         * a command or snippet the notice asks the person to run, shown verbatim in a monospace block with a Copy button, under the paragraphs. Never translated: it is what is typed
         */
        code?: string
        /**
         * steps the notice lists, in order, each marked done or still to do (the mark is also said to a screen reader), under the paragraphs
         */
        checklist?: {
          /**
           * the step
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
           * the step is done (a check mark); absent or false, it is still to do (an empty circle)
           */
          done?: boolean
        }[]
        /**
         * text shown verbatim, in monospace, when the reader opens Details (e.g. a controller's condition message)
         */
        details?: string
        /**
         * the values for the placeholders of the message `detailsKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `detailsKey`; if the message needs a value that is not here, `details` is shown.
         */
        detailsParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `details`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `details` is shown, so keep writing it.
         */
        detailsKey?: string
        /**
         * the notice's one-line title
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
         * the notice's tone: `info` (absent), or `warning` for something that will stop the person (e.g. a value the blueprint's served version refuses)
         */
        type?: 'info' | 'warning'
        [k: string]: unknown
      }[]
      /**
       * configuration for object fields in the form
       */
      objectFields?: {
        /**
         * the path of the object field
         */
        path: string
        /**
         * the field to display in the objects list
         */
        displayField: string
        /**
         * draws Move up and Move down on each row, and opens every row, so the order of the list is the person's to set and they can see it. The rows come out of the form in the order shown.
         */
        reorderable?: boolean
        /**
         * the list has exactly the rows it started with: no Add and no Remove. For a list whose rows are known to the page (the sections of a dashboard) and are only to be set, not made or deleted.
         */
        fixedRows?: boolean
        /**
         * names of fields of each row that go with the row but are not drawn: its identifier, or the field `displayField` already shows as the row's title. Their values are submitted as they were loaded.
         */
        hiddenFields?: string[]
      }[]
      /**
       * a sentence under the fields that restates what the person is building, re-said as they type: an ICU message (select and plural included) whose arguments are the form's own field names. A nested field `spec.threshold` is the argument `spec_threshold`; only text, numbers and booleans are said. A text that is a duration (`5m`, `1h30m`, `2d`) also gives `<field>_duration`, the same in words in the viewer's language ("5 minutes", "5 minuti"). A value not yet filled reads as "…", never "undefined". It is plain text: markup in the message gives no sentence and markup in a value is shown as typed. Absent: no sentence.
       */
      preview?: {
        /**
         * the message, in English: the sentence shown when the catalog has no entry for `catalogKey`, and the only one when there is no `catalogKey`. ICU, e.g. `Fires when {service} has more than {threshold, plural, one {# error} other {# errors}}`
         */
        sentence?: string
        /**
         * the i18n message key holding the same ICU message in every language, as `<area>.<widget>.<field>`. The viewer's language is used, else English, else `sentence`. The Form fills it with its values as they change, so it takes no `*Params`
         */
        catalogKey?: string
        /**
         * keep the sentence away until every field it uses has a value, instead of showing it with "…" in place of each empty one. Absent or false: the sentence shows from the start, with "…" for what is not typed yet
         */
        whenComplete?: boolean
      }
      /**
       * the words a closed choice shows for its values, while what is posted stays the raw value: a string field whose schema has an `enum` (and no `oneOf` of its own) shows each value's label in the viewer's language. A value with no entry shows itself; an entry for a value the `enum` does not list is ignored; an entry naming another kind of field is skipped. The field may also be an array whose `items` carry the `enum` (a multi-select): the items are labelled the same way. Typically for a value the portal injects (a target named `hub` that reads "This platform (hub)")
       */
      optionLabels?: {
        /**
         * the dotted path of the field
         */
        name: string
        options: {
          /**
           * the value, exactly as the `enum` lists it
           */
          value: string
          /**
           * what the person reads for that value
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
          /**
           * what choosing it means, under the label where the control has room for it (radio cards)
           */
          description?: string
          /**
           * the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it.
           */
          descriptionKey?: string
          /**
           * the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown.
           */
          descriptionParams?: {
            [k: string]: number | string
          }
          /**
           * true lists the option but makes it impossible to choose (a plan the person's quota does not allow): its radio card or its row in the Select's list is greyed and cannot be picked or typed into. Say why with `disabledReason`. Absent or false: the option can be chosen. A value already in the field stays until changed
           */
          disabled?: boolean
          /**
           * with `disabled`: why the option cannot be chosen, written under its name on its card or in the Select's list ("Needs the premium tier"), so a greyed option is never left unexplained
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
           * the heading this option is listed under in the Select's open list ("Tenants", "Platform"): options with the same heading are listed together, under it, in the order the headings first appear; options with none stay above the headings. Radio cards and the Review do not draw headings. Needs the field to be a Select (more than 6 options, or any without a `description`).
           */
          group?: string
          /**
           * the i18n message key for `group`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `group` is shown, so keep writing it.
           */
          groupKey?: string
          /**
           * the values for the placeholders of the message `groupKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `groupKey`; if the message needs a value that is not here, `group` is shown.
           */
          groupParams?: {
            [k: string]: number | string
          }
          /**
           * what choosing it puts at risk, in the warning colour: on its card where the choice is radio cards, under the field while it is the chosen option in a Select
           */
          warning?: string
          /**
           * the i18n message key for `warning`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `warning` is shown, so keep writing it.
           */
          warningKey?: string
          /**
           * the values for the placeholders of the message `warningKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `warningKey`; if the message needs a value that is not here, `warning` is shown.
           */
          warningParams?: {
            [k: string]: number | string
          }
        }[]
      }[]
      /**
       * top-level schema property names to omit from the schema-driven form
       */
      propertiesToHide?: string[]
      /**
       * antd Form requiredMark. `optional`: required fields carry no mark and every other field reads "(optional)"; in a schema form the optional fields then render in place, in schema order, instead of in the "Advanced" collapse. Absent: required fields are marked with an asterisk. `hidden`: no field carries a mark, required or not (antd `requiredMark={false}`)
       */
      requiredMark?: 'optional' | 'hidden'
      /**
       * when true (inline render only), the primary button validates and reveals an in-place read-only Review of the entered values before the real submit — the form stays mounted so 'Back to edit' preserves every value. Pair with buttonConfig.review / buttonConfig.reviewBack for custom labels.
       */
      reviewBeforeSubmit?: boolean
      /**
       * JSON schema (e.g. a blueprint CRD's openAPIV3Schema spec) rendered as form fields — the schema-driven alternative to `items`. Usually populated server-side via a widgetDataTemplate jq expression that extracts the spec schema. Note: a schema sourced from a CRD's openAPIV3Schema has its `properties` map serialized alphabetically (order lost); use `stringSchema` to preserve the source values.schema.json authoring order.
       */
      schema?: Record<string, unknown>
      /**
       * antd Form size
       */
      size?: 'small' | 'middle' | 'large'
      /**
       * Same JSON schema as `schema`, but as a raw JSON STRING. Preferred over `schema` when present: the client JSON.parses it, preserving key insertion order, so fields render in the source values.schema.json order rather than the alphabetized order a CRD-sourced object schema yields. Typically populated server-side from the blueprint's per-version jsonschema ConfigMap (which keeps authoring order). Falls back to `schema` when absent or not valid JSON.
       */
      stringSchema?: string
      /**
       * the id of the action to be called when the form is submitted. A Form submits EITHER through `actions` + `submitActionId` OR through `submitPost`; with neither or both it renders an error
       */
      submitActionId?: string
      /**
       * further action buttons drawn in the action bar beside the primary button, each running one of `actions` with the form's CURRENT values (the same values and the same validation as the submit: a button whose form is invalid shows the errors and sends nothing). The form stays open and keeps its values; the action's `onSuccessSetExtras` / `onErrorSetExtras` hand the answer to other widgets on the page. Use it for a check that must see what was typed, such as "Test connection" before Save. While one runs, the form's buttons are loading. An `actionId` that names no action is left out
       */
      secondaryActions?: {
        /**
         * the id of the action (in `actions`) this button runs
         */
        actionId: string
        /**
         * the button's text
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
         * icon name for the button
         */
        icon?: string
      }[]
      /**
       * page extras (set by an action's `onSuccessSetExtras` / `onErrorSetExtras`) to clear as soon as any value of this form changes, so an answer about what was typed does not outlive it: a passed "Test connection" stops enabling Save once the address is edited. Cleared keys read as absent in the other widgets' next read
       */
      clearExtrasOnEdit?: string[]
      /**
       * optional field-conditional submit routing: when present, the submit action is chosen at submit time from the value of the named field. Routes one form to different create targets (e.g. a 'target cluster' select where 'local' posts the blueprint instance and a remote spoke posts a RemoteInstall). Falls back to `default` (or `submitActionId`) when the field value has no mapping.
       */
      submitActionSelector?: {
        /**
         * form field whose current value selects the submit action
         */
        field: string
        /**
         * map of field-value → action id
         */
        map: {
          [k: string]: string
        }
        /**
         * action id used when the field value is not present in `map`
         */
        default?: string
      }
      /**
       * when true, the primary (submit) button is disabled. The fields, Cancel and the other buttons keep their own state (`disabled` disables the fields only). Use it with `notice`/`notices` when the form must say why it cannot be submitted, e.g. the caller may create the object in no namespace. While it is true a `typedConfirmation` is not asked (nothing typed could unblock the button); it is asked again, with nothing typed, as soon as the submit is allowed. (`submitDisabledWhenPristine` is different: editing unblocks it, so the confirmation stays.) Templatable through widgetDataTemplate. With reviewBeforeSubmit it disables the Review's own send button, not the edit step's Review button, so what was entered can still be reviewed. Absent or false: the button behaves as before.
       */
      submitDisabled?: boolean
      /**
       * when true, the form's action bar is a bar that appears, pinned to the bottom of the window, once a value differs from what the form opened with: it says how many values changed and which, with Discard (puts every value back) and Save (the primary button, labelled by buttonConfig.primary.label; buttonConfig.secondary.label labels Discard). With no change it is not shown. Not used inside a drawer, whose footer already counts changes. Absent or false: the action bar behaves as before.
       */
      unsavedChangesBar?: boolean
      /**
       * after a submit the server accepts, the primary button stays disabled for `seconds`, and the action bar says how long is left ("You can send again in 28 seconds."). A refusal with status 429 and a Retry-After header starts the same wait for the seconds it asks, whatever `seconds` says. Client-side only: reloading the page ends it. `seconds` is a number a CR can fill through widgetDataTemplate, so it can come from data (an intake's resend interval). Absent: no cooldown.
       */
      submitCooldown?: {
        /**
         * how long the button rests after an accepted submit, in seconds. Absent: only a server-asked wait (429 with Retry-After) rests it
         */
        seconds?: number
      }
      /**
       * when true, the primary (submit) button stays disabled until at least one field differs from its initial value (initialValues overlaid on schema defaults). Use for update forms where submitting an unchanged value is a no-op — e.g. a version picker pre-set to the currently-installed version.
       */
      submitDisabledWhenPristine?: boolean
      /**
       * a typed confirmation for a destructive submit. The form draws its own text input above the action bar, labelled `prompt` (e.g. "Type the cluster name to confirm"), says exactly what to type, and keeps the primary button (danger-styled) disabled until the input holds exactly `text` (compared as typed: case and spaces count). While the typed text is the start of `text` it says how many characters are left. What is typed is never a form value: it is not submitted, saved in a draft or shown in the review, and it is cleared after a submit. Use `text` through widgetDataTemplate to name the object being removed. While `submitDisabled` is true the input is not drawn (the button stays disabled and danger-styled); it is drawn again, empty, once the submit is allowed. Absent: the button behaves as before.
       */
      typedConfirmation?: {
        /**
         * the label of the confirmation input, e.g. "Type the cluster name to confirm"
         */
        prompt: string
        /**
         * the values for the placeholders of the message `promptKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `promptKey`; if the message needs a value that is not here, `prompt` is shown.
         */
        promptParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `prompt`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `prompt` is shown, so keep writing it.
         */
        promptKey?: string
        /**
         * exactly what must be typed, e.g. the name of the cluster being retired
         */
        text: string
        /**
         * makes the confirmation ask only for some choices: it applies while the form's `field` holds `equals` (compared as text), e.g. only when the Group chosen is Administrator. While it does not apply the primary button is not danger-styled, no text is asked and nothing blocks the submit. Absent: it always applies
         */
        when?: {
          /**
           * the name of the form field to read
           */
          field: string
          /**
           * the value of that field for which the confirmation applies
           */
          equals: string
        }
      }
      /**
       * the form's `publicSource` has to answer for the form to be sent. Set on a form that posts to a service (`submitPost`) whose `publicSource` is a read-only address of that same service that files nothing. A CLEAR failure of that read (404, a 5xx, or no answer at all) greys the submit button from the start, with its reason underneath, so nobody fills in a form that cannot be sent. A 429 (busy), any other 4xx, a body that is not JSON, a read still loading, and a path off the allowlist leave the submit usable: the send itself still decides. Without a `publicSource` it does nothing. (A path the page's allowlist does not admit needs no field: every public form says so from the start.)
       */
      submitNeedsSource?: boolean
      /**
       * submit by POSTing the form's values as JSON to an allow-listed same-origin path, instead of a snowplow write through `actions`/`submitActionId` (a Form has exactly one of the two). While it is in flight the form is disabled and the primary button loading. Each response is mapped to a `result` (replaces the form), `fieldErrors` or an inline `alert`; when an entry sets several, `result` wins, then `fieldErrors`
       */
      submitPost?: {
        /**
         * the same-origin path to POST JSON to. Sent through the page transport's allow-listed post: the path must be under one of the installation's PUBLIC_POST_PATHS, and no credential is ever sent (public page or signed in). Any other path is refused unsent
         */
        path: string
        /**
         * body key → the name of one of the page's fragment extras (the keys its root declares in `krateo.io/fragment-keys`), e.g. `{ submission: s, token: t }`: those values are sent in the request BODY, never in a URL, and never enter the form. A key the page was not opened with is left out
         */
        bodyExtras?: {
          [k: string]: string
        }
        /**
         * the page's fragment extras this form cannot work without, e.g. a confirmation link's `s` and `t`. When any key of `keys` is absent or empty, the `result` is shown instead of the form: the form never renders, its `fieldChecks` never fire and no request is sent. When all are present the form renders as usual. Use it when `bodyExtras` carries what the endpoint needs, so a page opened without them shows why instead of a form that can only fail
         */
        requiresExtras?: {
          /**
           * the names of fragment extras (the keys the page root declares in `krateo.io/fragment-keys`) that must all be present and non-empty
           *
           * @minItems 1
           */
          keys: [string, ...string[]]
          /**
           * an antd Result shown INSTEAD of the form when a key of `keys` is missing (see `requiresExtras`). It has no response to interpolate, so `{body.<dotted>}`, `{value}` and `{retryAfter}` are left as written. A `button` action works as in `responses[].result`
           */
          result: {
            /**
             * antd Result `status`
             */
            status: 'success' | 'info' | 'warning' | 'error'
            /**
             * antd Result `title`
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
             * antd Result `subTitle`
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
             * an icon name, as buttonConfig takes them (e.g. `fa-envelope`), in place of the status icon
             */
            icon?: string
            /**
             * the Result's actions, in order
             */
            extra?: {
              /**
               * `button`: an antd primary Button; `link`: a plain link, after `text`; `reopen`: a button that brings the form back with the values the person entered kept (e.g. "Use a different email"; with `clear` it comes back at its initial values), taking no `href`
               */
              kind: 'button' | 'link' | 'reopen'
              /**
               * only for `reopen`: the form comes back at its initial values (what was typed and every tick are cleared) instead of keeping what the person entered; absent or false keeps them. Use it when what was entered belongs to the answer just given (a consent given for one email address)
               */
              clear?: boolean
              /**
               * the button's or the link's text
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
               * an http(s) or mailto URL, or a path on the portal (`/…`, opened inside the app), with no whitespace or control characters; any other drops this action
               */
              href?: string
              /**
               * plain text before a `link`, e.g. `Already have an account?`
               */
              text?: string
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
            }[]
            /**
             * widgets drawn INSIDE this Result, under its text and above its actions, by `resourceRefId` among the Form's `resourcesRefs` (the way a Card's `items` name its children): a follow-up that belongs to this outcome and no other, e.g. a "get a new link" form inside an expired-link Result. Which Result shows is already decided by the response (or the check, or the missing extras) that carries it, so the children appear only with it. A child that is a Form posts its own submit. A reference no `resourcesRefs` entry resolves is shown as a missing part, as in every container; one the caller may not read draws nothing. Absent: the Result is what it always was
             */
            items?: {
              /**
               * the id of the `resourcesRefs` entry for the widget to draw
               */
              resourceRefId: string
            }[]
          }
        }
        /**
         * the client timeout in milliseconds; 10000 when absent. A timeout is `otherwise`. Leave room for an endpoint that holds its answer
         */
        timeoutMs?: number
        /**
         * body keys whose value is a field of the entry a pick chose, not of a form field: what is sent is exactly the entry that was drawn. A key is left out while its pick has no entry, and, with `onlyWhenChecked`, while that checkbox is not ticked.
         */
        bodyFromPicks?: {
          /**
           * the body key
           */
          key: string
          /**
           * the `name` of one of the form's `sourcePicks`
           */
          pick: string
          /**
           * the field of the chosen entry whose value is sent
           */
          field: string
          /**
           * the name of a checkbox: the key is sent only while it is ticked
           */
          onlyWhenChecked?: string
        }[]
        /**
         * the language the page is shown in, sent under a body key when the form's `publicSource` lists it. The service's list is matched by the same tag, else by the same primary language (`it` meets `it-IT`), and what is sent is the list's own spelling. The key is left out while the source has no such list, was not read, or does not list the language, so a service that does not know the key never gets it. After a 400 to a request that carried it the source is read again, and nothing is sent by itself.
         */
        bodyViewerLanguage?: {
          /**
           * the body key, e.g. `language`
           */
          key: string
          /**
           * dotted path, in the `publicSource`, of the list of language tags the service accepts
           */
          whenListedIn: string
        }
        /**
         * what each response means, tried in order (first match wins)
         */
        responses?: {
          /**
           * which answers this entry is for. Every condition given must hold; one left out matches anything. Entries are tried in order and the first match wins. An entry with no `when` matches every answer (entries after it are never reached). A request that got no answer (a network error, the client timeout) matches no entry: it is `otherwise`
           */
          when?: {
            /**
             * HTTP statuses, e.g. [429]
             */
            status?: number[]
            /**
             * a dotted path into the JSON response body, e.g. `status`; the entry matches only when that field is a string listed in `equals`
             */
            bodyField?: string
            /**
             * the values `bodyField` may hold for this entry to match
             */
            equals?: string[]
          }
          /**
           * an antd Result that REPLACES the form (and its buttons). Its strings may name `{body.<dotted>}` (a value from the response, e.g. `{body.username}`), `{value}` (a checked field's value) and `{retryAfter}`; they are plain text, never markup
           */
          result?: {
            /**
             * antd Result `status`
             */
            status: 'success' | 'info' | 'warning' | 'error'
            /**
             * antd Result `title`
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
             * antd Result `subTitle`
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
             * an icon name, as buttonConfig takes them (e.g. `fa-envelope`), in place of the status icon
             */
            icon?: string
            /**
             * the Result's actions, in order
             */
            extra?: {
              /**
               * `button`: an antd primary Button; `link`: a plain link, after `text`; `reopen`: a button that brings the form back with the values the person entered kept (e.g. "Use a different email"; with `clear` it comes back at its initial values), taking no `href`
               */
              kind: 'button' | 'link' | 'reopen'
              /**
               * only for `reopen`: the form comes back at its initial values (what was typed and every tick are cleared) instead of keeping what the person entered; absent or false keeps them. Use it when what was entered belongs to the answer just given (a consent given for one email address)
               */
              clear?: boolean
              /**
               * the button's or the link's text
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
               * an http(s) or mailto URL, or a path on the portal (`/…`, opened inside the app), with no whitespace or control characters; any other drops this action
               */
              href?: string
              /**
               * plain text before a `link`, e.g. `Already have an account?`
               */
              text?: string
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
            }[]
            /**
             * widgets drawn INSIDE this Result, under its text and above its actions, by `resourceRefId` among the Form's `resourcesRefs` (the way a Card's `items` name its children): a follow-up that belongs to this outcome and no other, e.g. a "get a new link" form inside an expired-link Result. Which Result shows is already decided by the response (or the check, or the missing extras) that carries it, so the children appear only with it. A child that is a Form posts its own submit. A reference no `resourcesRefs` entry resolves is shown as a missing part, as in every container; one the caller may not read draws nothing. Absent: the Result is what it always was
             */
            items?: {
              /**
               * the id of the `resourcesRefs` entry for the widget to draw
               */
              resourceRefId: string
            }[]
          }
          /**
           * errors on the fields the response names. A field's message is `ruleMessages[<the body's ruleFrom>]`, else `fieldMessages[<field>]`, else `message`, else "Check this field.". Names the form does not have are ignored; if none is left, `message` shows as an error Alert
           */
          fieldErrors?: {
            /**
             * dotted field paths, always named
             */
            names?: string[]
            /**
             * a dotted path into the response body holding an array of field names, e.g. `fields`
             */
            namesFrom?: string
            /**
             * a dotted path into the response body naming a rule, e.g. `rule`
             */
            ruleFrom?: string
            /**
             * rule → message
             */
            ruleMessages?: {
              [k: string]: string
            }
            /**
             * field (dotted path) → message
             */
            fieldMessages?: {
              [k: string]: string
            }
            /**
             * the message for a field with no other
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
           * an antd Alert directly above the form's buttons (not a toast); cleared when the next submit starts. Strings may name `{body.<dotted>}` and `{retryAfter}`
           */
          alert?: {
            /**
             * antd Alert `type`
             */
            type: 'warning' | 'error' | 'info'
            /**
             * antd Alert `title`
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
             * antd Alert `description`
             */
            description?: string
            /**
             * the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown.
             */
            descriptionParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it.
             */
            descriptionKey?: string
            /**
             * the description instead of `description` when the response carries a Retry-After of a positive number of seconds; `{retryAfter}` is that wait ("30 seconds", or whole minutes above 60: "2 minutes"), stated once, with no countdown
             */
            retryAfterDescription?: string
            /**
             * the values for the placeholders of the message `retryAfterDescriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `retryAfterDescriptionKey`; if the message needs a value that is not here, `retryAfterDescription` is shown.
             */
            retryAfterDescriptionParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `retryAfterDescription`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `retryAfterDescription` is shown, so keep writing it.
             */
            retryAfterDescriptionKey?: string
          }
          /**
           * the answer says that what the form showed has changed since it was drawn (the source it reads was updated): the named fields are cleared (a checkbox unticked) with `fieldMessage` under them, every other value is kept, the `publicSource` is read again so the new text and its version are drawn, and `alert` is shown above the buttons. Used instead of `result`, `fieldErrors` and `alert` of the same entry.
           */
          changedSource?: {
            /**
             * the field of the response body (a dotted path) listing the names of what changed
             */
            namesFrom: string
            /**
             * a name in that list → the form field it stands for; a name not listed here is used as written, and names that are no field of the form are ignored
             */
            fieldMap?: {
              [k: string]: string
            }
            /**
             * the message shown under each field that was cleared
             */
            fieldMessage?: string
            /**
             * the values for the placeholders of the message `fieldMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `fieldMessageKey`; if the message needs a value that is not here, `fieldMessage` is shown.
             */
            fieldMessageParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `fieldMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `fieldMessage` is shown, so keep writing it.
             */
            fieldMessageKey?: string
            /**
             * an antd Alert directly above the form's buttons (not a toast); cleared when the next submit starts. Strings may name `{body.<dotted>}` and `{retryAfter}`
             */
            alert?: {
              /**
               * antd Alert `type`
               */
              type: 'warning' | 'error' | 'info'
              /**
               * antd Alert `title`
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
               * antd Alert `description`
               */
              description?: string
              /**
               * the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown.
               */
              descriptionParams?: {
                [k: string]: number | string
              }
              /**
               * the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it.
               */
              descriptionKey?: string
              /**
               * the description instead of `description` when the response carries a Retry-After of a positive number of seconds; `{retryAfter}` is that wait ("30 seconds", or whole minutes above 60: "2 minutes"), stated once, with no countdown
               */
              retryAfterDescription?: string
              /**
               * the values for the placeholders of the message `retryAfterDescriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `retryAfterDescriptionKey`; if the message needs a value that is not here, `retryAfterDescription` is shown.
               */
              retryAfterDescriptionParams?: {
                [k: string]: number | string
              }
              /**
               * the i18n message key for `retryAfterDescription`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `retryAfterDescription` is shown, so keep writing it.
               */
              retryAfterDescriptionKey?: string
            }
          }
        }[]
        /**
         * the outcome for anything no entry matched, a network error and the timeout; when absent, an error Alert "We couldn't send this form."
         */
        otherwise?: {
          /**
           * an antd Result that REPLACES the form (and its buttons). Its strings may name `{body.<dotted>}` (a value from the response, e.g. `{body.username}`), `{value}` (a checked field's value) and `{retryAfter}`; they are plain text, never markup
           */
          result?: {
            /**
             * antd Result `status`
             */
            status: 'success' | 'info' | 'warning' | 'error'
            /**
             * antd Result `title`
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
             * antd Result `subTitle`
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
             * an icon name, as buttonConfig takes them (e.g. `fa-envelope`), in place of the status icon
             */
            icon?: string
            /**
             * the Result's actions, in order
             */
            extra?: {
              /**
               * `button`: an antd primary Button; `link`: a plain link, after `text`; `reopen`: a button that brings the form back with the values the person entered kept (e.g. "Use a different email"; with `clear` it comes back at its initial values), taking no `href`
               */
              kind: 'button' | 'link' | 'reopen'
              /**
               * only for `reopen`: the form comes back at its initial values (what was typed and every tick are cleared) instead of keeping what the person entered; absent or false keeps them. Use it when what was entered belongs to the answer just given (a consent given for one email address)
               */
              clear?: boolean
              /**
               * the button's or the link's text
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
               * an http(s) or mailto URL, or a path on the portal (`/…`, opened inside the app), with no whitespace or control characters; any other drops this action
               */
              href?: string
              /**
               * plain text before a `link`, e.g. `Already have an account?`
               */
              text?: string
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
            }[]
            /**
             * widgets drawn INSIDE this Result, under its text and above its actions, by `resourceRefId` among the Form's `resourcesRefs` (the way a Card's `items` name its children): a follow-up that belongs to this outcome and no other, e.g. a "get a new link" form inside an expired-link Result. Which Result shows is already decided by the response (or the check, or the missing extras) that carries it, so the children appear only with it. A child that is a Form posts its own submit. A reference no `resourcesRefs` entry resolves is shown as a missing part, as in every container; one the caller may not read draws nothing. Absent: the Result is what it always was
             */
            items?: {
              /**
               * the id of the `resourcesRefs` entry for the widget to draw
               */
              resourceRefId: string
            }[]
          }
          /**
           * errors on the fields the response names. A field's message is `ruleMessages[<the body's ruleFrom>]`, else `fieldMessages[<field>]`, else `message`, else "Check this field.". Names the form does not have are ignored; if none is left, `message` shows as an error Alert
           */
          fieldErrors?: {
            /**
             * dotted field paths, always named
             */
            names?: string[]
            /**
             * a dotted path into the response body holding an array of field names, e.g. `fields`
             */
            namesFrom?: string
            /**
             * a dotted path into the response body naming a rule, e.g. `rule`
             */
            ruleFrom?: string
            /**
             * rule → message
             */
            ruleMessages?: {
              [k: string]: string
            }
            /**
             * field (dotted path) → message
             */
            fieldMessages?: {
              [k: string]: string
            }
            /**
             * the message for a field with no other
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
           * an antd Alert directly above the form's buttons (not a toast); cleared when the next submit starts. Strings may name `{body.<dotted>}` and `{retryAfter}`
           */
          alert?: {
            /**
             * antd Alert `type`
             */
            type: 'warning' | 'error' | 'info'
            /**
             * antd Alert `title`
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
             * antd Alert `description`
             */
            description?: string
            /**
             * the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown.
             */
            descriptionParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it.
             */
            descriptionKey?: string
            /**
             * the description instead of `description` when the response carries a Retry-After of a positive number of seconds; `{retryAfter}` is that wait ("30 seconds", or whole minutes above 60: "2 minutes"), stated once, with no countdown
             */
            retryAfterDescription?: string
            /**
             * the values for the placeholders of the message `retryAfterDescriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `retryAfterDescriptionKey`; if the message needs a value that is not here, `retryAfterDescription` is shown.
             */
            retryAfterDescriptionParams?: {
              [k: string]: number | string
            }
            /**
             * the i18n message key for `retryAfterDescription`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `retryAfterDescription` is shown, so keep writing it.
             */
            retryAfterDescriptionKey?: string
          }
        }
      }
      /**
       * entries of the `publicSource` list chosen by the viewer's language, for the fields that name one (`checkboxes[].fromPick`, `submitPost.bodyFromPicks`). Each pick looks at the object `block` of the source: while the source has no such object nothing depends on the pick and the form is exactly as written. The entry whose language is the viewer's is chosen (the same tag, else the same primary language, so `it` and `it-IT` meet), else the entry of the language `fallbackLanguage` names, else none: an entry is never chosen as "the first one".
       */
      sourcePicks?: {
        /**
         * the name fields and the body refer to
         */
        name: string
        /**
         * dotted path of the object in the source that carries the feature; while it is absent the pick is off
         */
        block: string
        /**
         * dotted path, inside the block, of the list of entries, one per language
         */
        from: string
        /**
         * dotted path, inside the block, of the language tag to use when the viewer's language has no entry
         */
        fallbackLanguage?: string
        /**
         * the entry's field that holds its language tag (default `language`)
         */
        languageField?: string
      }[]
      /**
       * a static, open catalogue for a field: the options are offered, and any typed value is kept
       */
      suggestions?: {
        /**
         * the name of the field
         */
        name: string
        /**
         * the catalogue, in the order it is shown
         */
        options: {
          /**
           * the value written into the field
           */
          value: string
          /**
           * shown instead of the value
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
           * a muted second line
           */
          description?: string
          /**
           * the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown.
           */
          descriptionParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it.
           */
          descriptionKey?: string
          /**
           * the heading the option is grouped under
           */
          group?: string
          /**
           * the values for the placeholders of the message `groupKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `groupKey`; if the message needs a value that is not here, `group` is shown.
           */
          groupParams?: {
            [k: string]: number | string
          }
          /**
           * the i18n message key for `group`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `group` is shown, so keep writing it.
           */
          groupKey?: string
        }[]
      }[]
      /**
       * string fields drawn as a multi-line TextArea instead of a one-line Input. An entry naming a field that is not a string, or that has an `enum` or a `oneOf`, is ignored
       */
      textareas?: {
        /**
         * the dotted path of a string field
         */
        name: string
        /**
         * the most rows the TextArea grows to; past it the text scrolls inside the box. Absent, the TextArea grows to show all of its text. Never less than `rows`. Not used with `fill`, whose TextArea takes the height left in the container
         */
        maxRows?: number
        /**
         * the TextArea's height in rows when it holds little text, and its smallest height as the text grows; 3 when absent
         */
        rows?: number
        /**
         * when true, the TextArea grows to take the height left in the form's container (a drawer's body), never shorter than `rows`; the form's other fields keep their size. Outside a container with a bounded height it is drawn `rows` high
         */
        fill?: boolean
      }[]
      /**
       * a heading above the form's fields. It goes with the form when a `submitPost` or `fieldChecks` result replaces it, so a page's heading can live in the Form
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
       * the messages a field's validation shows, in place of the generated ones. A checkbox has its own, in `checkboxes`
       */
      validationMessages?: {
        /**
         * the dotted path of a field
         */
        name: string
        /**
         * shown when the field is required and left empty, in place of "<Label> is required"
         */
        requiredMessage?: string
        /**
         * the values for the placeholders of the message `requiredMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `requiredMessageKey`; if the message needs a value that is not here, `requiredMessage` is shown.
         */
        requiredMessageParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `requiredMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `requiredMessage` is shown, so keep writing it.
         */
        requiredMessageKey?: string
        /**
         * shown when the value does not match the field's `pattern`, in place of the expression itself: say the rule in words (what is allowed, what it must start with)
         */
        patternMessage?: string
        /**
         * the values for the placeholders of the message `patternMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `patternMessageKey`; if the message needs a value that is not here, `patternMessage` is shown.
         */
        patternMessageParams?: {
          [k: string]: number | string
        }
        /**
         * the i18n message key for `patternMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `patternMessage` is shown, so keep writing it.
         */
        patternMessageKey?: string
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
