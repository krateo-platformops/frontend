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

Config `SERVICE_ACTIONS` (a JSON object, no default) maps each service name to one path prefix on this origin:

```json
{ "groups": { "prefix": "/groups/api/v1", "audience": "groups-service", "acr": "gold", "maxAgeSeconds": 300 } }
```

- A service that is not listed: the action is drawn disabled, with a reason, and nothing is ever sent.
- The address the browser would really request (after `..` and encoded dots are resolved) must stay under the prefix.
  Another origin, whitespace, backslashes and control characters are refused. The check happens BEFORE the token is
  asked for.
- Separate from `PUBLIC_POST_PATHS` (whose requests carry no token). A public page has no way to make this call; the
  action is drawn disabled there.
- The token goes in `Authorization` only, never in a cookie.
- `audience`: before the change the portal exchanges the session's token for one made for that audience and sends only
  that one, for this one request, never stored. The session's token never reaches such a service. A failed exchange
  sends nothing and says so.
- `acr` and `maxAgeSeconds`: the existing step-up flow asks for that level before anything is sent, and again when
  the held verification is older than `maxAgeSeconds` (read from the token's `iat`; a token with none counts as too
  old). A refusal carrying `krateo:step-up-required acr=...` starts the same flow. After verification the person
  clicks once more; nothing is sent by itself.

## What the person sees

- A refusal shows the action's sentence (`errorMessageCases`, else `errorMessage`, else a plain one for the status),
  "Try again in N seconds" when the answer carried `Retry-After`, and the causes. The service's own text is never shown.
- `causeLinks` says, per `reason`, where a cause links to: a portal path whose placeholders come from the parts of
  `field`, cut at `split` into exactly `parts`. A cause with no entry, or whose `field` does not cut into the named
  parts, is shown as text. Nothing is guessed from the cause's message.
- A connection that breaks after the request was sent reads as "not sure this was done": the page rereads and nothing
  is sent again. One click is one request, and nothing is retried automatically.
- An expired session is the in-place sign-in, as everywhere else.
