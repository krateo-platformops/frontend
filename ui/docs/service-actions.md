# Service actions: a change to a service, with the person's token

`actions.service[]` changes something in a service that is not the Kubernetes API (a groups service, say), with the
signed-in person's token. It is available wherever actions are: a Button, a Form, Dropdown items, Table and Listy row
actions. The full field list is in `widgets-api-reference.md`; this page is the behaviour.

## What an action says

```yaml
actions:
  service:
    - id: delete-group
      type: service
      service: groups                 # the NAME of an entry in config, never an address
      method: DELETE                  # POST | PUT | PATCH | DELETE
      path: /groups/${id}             # relative to the entry's prefix
      query: { people: '${people}' }  # DELETE .../groups/ops?people=5
      confirmation: { title: 'Delete ${id}?', message: 'Removes ${id} for everyone in it.', okLabel: Delete }
      errorMessage: The group is still in use, so it was not deleted.
      causeLinks:
        - { reason: RoleBinding, split: '/', parts: [namespace, name], path: '/rolebindings/${namespace}/${name}' }
      onSuccessNavigateTo: ${ "/groups/" + .response.id }
```

- **Placeholders** read the row (or the form), then the page's parameters; the row or form wins. Each value is encoded
  as ONE path segment (or ONE query value): it can never add a segment, a `?` or a `..`. A value that is missing,
  empty, not plain text, or `.`/`..` sends nothing and says so. A whole path computed by an expression is not
  accepted: the check on where the token may go needs to see the fixed part.
- **Body, confirmation, waiting state, messages, `errorMessageCases`, extras and navigation** are those of `rest`.
  The action is always confirmed. `onSuccessNavigateTo`, `successMessage` and the `errorMessageCases` params read
  `.response` (`.response.message` starts with the service's code, `in_use: ...`; `.response.details.causes[]`).
- Afterwards the page rereads what it shows. There is no watch on a service.

## What may receive the token

Config `SERVICE_ACTIONS` (a JSON object as a string, no default) maps each service name to one path prefix on this origin:

```json
{ "groups": { "prefix": "/identity/v1/groups", "acr": "gold", "maxAgeSeconds": 300, "audience": "krateo-groups" } }
```

- A service that is not listed, or whose entry is invalid: the action is drawn disabled ("Changes to this aren’t set up
  on this installation.") and nothing is ever sent. The console says which entry is invalid and why.
- The address the browser would really request must be EXACTLY the one that was built (a `..` or an encoded dot is
  refused even when it would land inside), under the prefix. Another origin, whitespace, backslashes and control
  characters are refused. The check happens BEFORE any token is asked for. `path` is optional: without it the request
  goes to the prefix itself, with no trailing slash added.
- Separate from `PUBLIC_POST_PATHS` (whose requests carry no token). A public page has no way to make this call; the
  action is drawn disabled there.
- The token goes in `Authorization` only, never in a cookie. `redirect: 'error'`: a redirect never carries it on.
- `acr` and `maxAgeSeconds` come together: the existing step-up flow asks for that level before anything is sent, and
  again when the held verification is older than `maxAgeSeconds` (measured from `auth_time` in the step-up token; a token
  with none counts as too old). An entry with only one of them is invalid.
- `audience` needs both. The person's verified step-up token goes to the sign-in service (`POST /exchange`, body
  `{"audience": …}`, nothing else) and the token it answers with is the only one the service receives, for this one
  request, never stored. The session's token never reaches such a service, and there is no fallback to it.
  The audience must equal the audience the service itself accepts (`krateo-groups` is the groups service's own) and be listed in
  the sign-in service's `audienceExchange.audiences`; one that is not listed is refused with `audience_not_allowed`.
  The sign-in service's refusals are read from `details.causes[0].reason`: `stepup_missing` and `stepup_stale` ask for
  the code; `audience_not_allowed` says changes are not set up on this installation; `token_invalid` is the session
  resume; anything else says the permission could not be had, and nothing is sent.
- A refusal from the service carrying `krateo:step-up-required acr=… capability=…;` starts the same flow. After
  verification the person clicks once more; nothing is sent by itself.

## What the person sees

- A refusal shows the action's sentence (`errorMessageCases`, else `errorMessage`, else a plain one for the status),
  "Try again in N seconds" when the answer carried `Retry-After`, and the causes. The service's own text is never shown.
- `causeLinks` says, per `reason`, where a cause links to: a portal path whose placeholders come from the parts of
  `field`, cut at `split` into exactly `parts`. A cause with no entry, or whose `field` does not cut into the named
  parts, is shown as text. Nothing is guessed from the cause's message.
- Three answers mean "nobody knows whether it was done", and all three read as "Not sure this was done": the page
  rereads, nothing is sent again, and no wait is offered. They are:
  - a connection that breaks after the request was sent;
  - **a convention any service may use:** a Kubernetes Status whose `details.causes[0].reason` is `OutcomeUnknown`
    (e.g. a 503 from a service that lost the answer of what it asked for);
  - a 502 or 504 with no Status in the body (something in between gave up; the service may have done it).
  An `errorMessageCases` entry may still give its own sentence, but the title stays. A 503 (or 502/504) with a Status and
  any other reason still means nothing changed ("Not done").
- One click is one request, and nothing is retried automatically.
- An expired session is the in-place sign-in, as everywhere else.

## A Form that submits through a service action

A Form's `submitActionId` may name a `service` action ("Create group", "Add person"). The body is the form's values (with
the action's `payloadToOverride`, whose entries can also build the whole body from nothing when there is no form: a row action or a Button), and with no `path` it goes to the service's prefix itself. If the
service is not listed, or this is a public page, the submit button is disabled and says why ("Changes to this aren’t set
up on this installation."). A refusal is shown in the form, above its buttons, with the action's sentence, "Try again in N
seconds" when the answer asked for a wait, and what stands in the way (linked where `causeLinks` says); what was typed
is kept. The service's own text is never shown, not even in the collapsed response.

## Agentiko, and the builders' checks

- A service action is a change. When Agentiko presses a control that runs one it is always dispatched with its
  confirmation, so the person confirms it in the page; a Form's submit is refused to the agent like any other submit. The
  step-up window a gated change opens is the person's: nothing answers it for them. A change never runs on mount.
- The page lint (used by the preview gate and the builder gate, and by the builders) judges a draft against the widget's
  own schema. `service` is a NAME (letters, digits, `.`, `_`, `-`; never an address), `path` starts with a single `/`
  and carries no `?`, `#`, backslash or whitespace, and the item takes no other field, so a draft that carries an
  address, a host, a header or an expression for the whole path is refused.
- A refusal that lists causes stays on screen until it is closed.
