# Action extras: handing the page a small answer

A `rest` action can hand the other widgets of its page a few small values from its answer, and a Form can run an action beside its
submit, with the form's current values. Together they make a "check, then save" page: a **Test fetch** button, a result panel beside
the form, and **Save** enabled only after a passing test. A probe RESTAction answered by POST is not stored and is not pushed live,
so this is how its answer reaches the page.

## The fields

| Field | On | What it does |
|---|---|---|
| `onSuccessSetExtras` | every rest action (Button, Card, Collapse, Form, Listy, Table) | key -> `${…}` jq over the answer, or plain text. Set after a 2xx (and a passing `verify`), before the page's widgets are read again. |
| `onErrorSetExtras` | the same | the same, after a refusal: `.response` is the error body. A failed probe sets nothing from `onSuccessSetExtras`. |
| `secondaryActions` | Form | buttons beside the primary one, each `{actionId, label (+ labelKey/labelParams), icon}`. Each runs a `rest` action from `actions` with the form's current values after the form's own validation; the form stays open. |
| `clearExtrasOnEdit` | Form | extras to drop as soon as any value of the form changes, so an answer about what was typed does not outlive it. |

The jq input is the one `successMessage` and `verify` read: `.response` is what the server answered and `.json` the request body.

## Reading them

A widget on the page reads them by their key, at the top level of its template data: `${ .probeOk }` in its `widgetDataTemplate`
(and in `resourcesRefsTemplate`). Setting one reloads every widget on the page. So the panel is an Alert (or Descriptions) whose
`title`, `description` and `type` come from `.probeOk` and `.probeMessage`, and Save is `submitDisabled: ${ .probeOk != "true" }`.
See `example-form-probe-then-save`. An extra is always text: a passing probe sets `"true"`, not `true`.

## Choosing the keys

snowplow merges extras into the template data without overwriting: **a key the widget's own data already has (its `apiRef` result) wins
over an extra of the same name**, so the widget would read the data, not the probe. And snowplow **refuses** a read whose extras name a key
a RESTAction writes itself, with a 400 that fails the whole read: the stage names, every stage's `errorKey`, `error` (the default
`errorKey`) and `slice`. The schema refuses `slice` and `error` (and more than 16 keys); the names of the page's own stages cannot be
known to it. Give the keys a distinctive prefix (`probeOk`, `probeMessage`) and none of this applies.

## Rules

- **Page memory only.** They are never written to the address bar or the history and never stored. A widget that carries any reads through `POST /call/read` with the extras in the body, never in a URL. Leaving the page drops them all. In a drawer or modal an action sets nothing.
- **Small.** A string, number or boolean is kept as text, anything else as its JSON text. A value is cut at 512 characters and a page keeps at most 16 keys. A long result belongs in a stored object the panel reads.
- **No live refresh** on a page while extras are set: those reads ride in a body, which the live-refresh channel cannot carry.
- Applies to a single write: not to `ops` or `fanOutPath`.
