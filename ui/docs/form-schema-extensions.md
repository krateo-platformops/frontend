---
type: Configuration
title: frontend — Form field configuration
description: The lists in a schema-driven Form's widgetData that configure its fields by name — autocomplete and dependencies (options from a RESTAction), displayingDependencies (show/hide), objectFields (list-row titles), suggestions, notice — what each renders, how a field is named, and the rules an options RESTAction must follow.
resource: forms.widgets.templates.krateo.io
tags: [widgets, form, schema, blueprints]
timestamp: 2026-10-30T00:00:00Z
---

# Form field configuration

A schema-driven Form (`widgetData.stringSchema` or `widgetData.schema`) renders one control
per property. Lists beside the schema, in `widgetData`, change what a control does. Each entry
names its field:

| List | Does |
| --- | --- |
| `autocomplete` | loads a field's options from a RESTAction; typed text is kept unless `closed` |
| `dependencies` | loads a field's options from a RESTAction with another field's value; a closed list unless `closed: false` |
| `displayingDependencies` | shows a field only while another field has a value, or a given one |
| `objectFields` | which item field titles the rows of a list of objects |
| `suggestions` | a static, open catalogue — see [autocomplete-and-dependencies](./autocomplete-and-dependencies.md) |

`notice` (a string) is shown above the fields.

These are the lists of the previous frontend, with the same keys; `closed`, `minChars` and
`fallback` are new. They are typed in `Form.schema.json`, so the Form CRD declares them: the API
server rejects a malformed entry in a Form, and snowplow validates the resolved `widgetData` —
lists a `widgetDataTemplate` fills included — before it serves the widget.

Standard keywords on the schema are honoured too: `required`, `enum`, `default`, `pattern`,
`minLength`/`maxLength`, `minimum`/`maximum` (both exclusive forms), `minItems`/`maxItems`,
`format: password` / `writeOnly` (a secret field). The form checks them beside the field,
before the confirm step; the API server still validates what reaches it.

```yaml
widgetData:
  schema:
    type: object
    properties:
      region: { type: string, title: Region }
      zone: { type: string, title: Zone }
      owner: { type: string, title: Owner }
      service:
        type: object
        properties:
          type: { type: string, enum: [ClusterIP, NodePort] }
          nodePort: { type: integer }
      hosts:
        type: array
        items:
          type: object
          properties:
            host: { type: string }
            zone: { type: string }
  autocomplete:
    - { name: region, resourceRefId: regions, closed: true }
    - { name: owner, resourceRefId: users, extra: { key: q }, minChars: 2 }
  dependencies:
    - { name: zone, dependsOn: { name: region }, resourceRefId: zones, extra: { key: region } }
    - { name: hosts.zone, dependsOn: { name: region }, resourceRefId: zones, extra: { key: region } }
  displayingDependencies:
    - name: service.nodePort
      dependsOn: { name: service.type, conditionType: value, value: { type: string, stringValue: NodePort } }
  objectFields:
    - { path: hosts, displayField: host }
```

## Naming a field

`name`, `path` and `dependsOn.name` are dotted paths from the root of the form:
`service.nodePort`. A path goes through a list without an index — `hosts.zone` is the `zone` of
every `hosts` row — and a `dependsOn.name` inside the same list (`hosts.region`) reads the same
row. An entry naming no field of the schema is skipped.

## `autocomplete` and `dependencies` — options from a RESTAction

| Key | Meaning |
| --- | --- |
| `name` | the field |
| `resourceRefId` | the id of one of the Form's `resourcesRefs`: a GET of a RESTAction. Never a URL |
| `closed` | `true`: only a listed value is accepted (a Select); `false`: the list suggests and typed text is kept (an AutoComplete). Default `false` for `autocomplete`, `true` for `dependencies`, as the previous frontend rendered them |
| `extra.key` | `autocomplete`: search as the person types, sending the text under this `extras` name. `dependencies`: the `extras` name the parent's value is sent under |
| `minChars` | `autocomplete` with `extra`: the shortest text that is sent (default 2) |
| `dependsOn.name` | `dependencies`: the field the options depend on |
| `fallback` | `"manual"`: a closed field whose options cannot be had takes a typed value (see *When the source is down*) |

A field in both lists depends on the other field. An array field picks several values
(`multiple` when closed, `tags` when open).

**The RESTAction answers with the list in `status`** — the output of its `filter`:
`[{ "label": "Europe", "value": "eu", "description": "optional second line" }]`, or bare
values (`["eu", "us"]`). Anything else reads as a failed load.

**What the field does.**

- It stores the option's **value** only: the payload, drafts and Agentiko see `"eu"`. The
  Review shows a top-level option field by the label it was picked by: *Europe (eu)*.
- A dependent field makes no call while the parent is empty ("Choose Region first."), then
  calls with `extras: { region: <value> }`. When the *person* changes the parent, the field is
  cleared, and so is anything that depends on it. Initial values, a resumed draft and an
  Agentiko draft keep every value they set.
- An `autocomplete` with `extra` sends the typed text, debounced (300 ms), from `minChars`
  characters; the RESTAction filters. Without it the list loads once and is filtered in the
  browser.
- A **closed** list loaded in full is enforced: a value not in it (one that arrived from a
  draft or Agentiko, say) fails validation.
- A missing ref, or one snowplow resolved with `allowed: false`, disables the field and says
  why, with no call. A failed load says so under the field with a Retry. No toasts.

**When the source is down.** A call that has not answered after 15 s is a failed load, never an
endless "Loading…". An **open** field takes typed text whatever its source does, and says so
("The options could not be loaded. You can type the value."). A **closed** field stays closed —
an empty Select cannot be filled, so the form cannot be submitted while its source is down —
unless it sets `fallback: manual`: then a failed load, or a list loaded in full that comes
back empty, turns it into a text input (a number input for a number, tags for an array), with
Retry. That value is not checked against a list, since there is none; when the source answers
again, a value not in its list is flagged as for any closed field, and the API server still
validates what reaches it. A search that finds nothing is not a fallback case.

**Refused** (the field is disabled with the reason, nothing is called): a secret as the parent
(its value would travel in a URL, a log line and a cache key); `username`, `groups`,
`displayName`, `email`, `sub` or `uid` as an `extra.key` (the names a RESTAction reads the
caller's identity from: snowplow does not strip request extras on the RESTAction path); a
`dependsOn` naming no field; a dependency cycle. A secret field never loads options.

**Where the refs come from.** The Form lists each RESTAction in `resourcesRefs`, with the `id`
the entry's `resourceRefId` names; snowplow resolves its path and whether the caller may call
it. A blueprint form gets its lists and refs from the portal's formdef, which builds its
`widgetData`.

## Writing an options RESTAction

```yaml
apiVersion: templates.krateo.io/v1
kind: RESTAction
metadata:
  name: zones
  namespace: my-blueprints        # the blueprint's namespace
  annotations:
    krateo.io/form-options: "true"
spec:
  api:
    - name: zones
      dependsOn:
        name: ""
        # no region, no call — the gate the portal's lint-ra-paths enforces
        iterator: '[ { region: (.region // "") } | select(.region != "") ]'
      path: ${ "/apis/example.io/v1/zones?labelSelector=region%3D" + (.region | @uri) }
      verb: GET
      filter: '[.zones.items[]? | {label: .spec.displayName, value: .metadata.name}]'
  filter: '[(.zones // [])[]]'
```

- **Escape every typed value with `@uri`.** `extras` arrive as top-level keys, and a path is a
  request to the API server as the caller: an unescaped `default/secrets/x?` is a different
  request.
- **Never read Secrets.** Whatever a step fetches lands in snowplow's cache and, through the
  filter, in a dropdown.
- **Answer with a list**, and leave out `continueOnError` where a 403 should read as "could not
  be loaded" rather than as an empty list.
- Each distinct value creates its own snowplow cache cell: keep `minChars` meaningful.

The portal's `scripts/lint-form-options.py` checks the first three on every RESTAction
annotated `krateo.io/form-options: "true"`.

## `displayingDependencies` — show or hide a field

| Key | Meaning |
| --- | --- |
| `name` | the field |
| `dependsOn.name` | the field the condition reads |
| `dependsOn.conditionType` | `value`: shown while that field equals `value`; `notEmpty`: shown while it has a value |
| `dependsOn.value` | with `value`: the expected value, typed — `{ type: string, stringValue }`, `integer`/`integerValue`, `boolean`/`booleanValue`, `array`/`arrayValue`, `option`/`optionValue.value`, `null` |

Several entries for one field must all hold. A hidden field is not rendered: it is not
validated (`required` included), not submitted, not reviewed, not counted under "Advanced",
and a saved draft leaves it out. Its value stays in the form, so it comes back when the field
is shown again, and an edit form (a merge-patch) leaves the stored value alone. A condition the
form cannot read leaves the field visible.

This is the form's rule only: the API server does not apply it. In a blueprint, write an
`if`/`then` in its `values.schema.json` for Helm to enforce the same rule when the composition
is deployed — its error then appears on the composition's status.

## Lists of objects

An array whose `items` declare `properties` renders one card per row, titled by its
`objectFields` entry's `displayField` (an item field; a dotted path such as `subjects.name`
reaches into it), else the first required string field, else the first string field: *Hosts 2 · api.example.com*. Rows collapse to that title — a row with a
validation error opens itself — and `minItems` / `maxItems` gate removing and adding rows.

Three more keys on an `objectFields` entry make a list whose rows the page knows and the person only
sets (the sections of a dashboard): `reorderable` draws Move up and Move down on each row and opens
every row, `fixedRows` removes Add and Remove, and `hiddenFields` names row fields that are carried
with the row and submitted as loaded but not drawn (its identifier, or the `displayField` the row's title
already shows). A fixed list's rows are named by their title alone.

```yaml
objectFields:
  - { path: sections, displayField: label, reorderable: true, fixedRows: true, hiddenFields: [id, label] }
```

An array whose `items` are objects with **no** declared fields (`imagePullSecrets`,
`tolerations`) is edited as key/value rows per item. Values are sent as `true`/`false` or as a
number when written in canonical form (`300`, not `0300`), else as the string typed; "Edit as
JSON" gives exact control, and a list with nested objects opens as JSON.

## `sourcePicks` — texts from a public source, in the viewer's language

A form that reads a small public JSON (`publicSource`) can draw a checkbox from a list of texts in it, one per language, and send which one was drawn.

```yaml
publicSource: { path: /service/api/v1/config }
sourcePicks:
  - { name: first, block: doc, from: first.texts, fallbackLanguage: defaultLanguage }
checkboxes:
  - { name: agree, fromPick: first }          # the text of the chosen entry is the label
submitPost:
  path: /service/api/v1/requests
  bodyFromPicks:
    - { key: firstVersion, pick: first, field: version }
  responses:
    - when: { status: [409], bodyField: code, equals: [TextChanged] }
      changedSource:
        namesFrom: fields
        fieldMap: { firstVersion: agree }
        fieldMessage: Confirm the new text
        alert: { type: warning, title: The text changed. }
```

- **Pick.** `block` is the object of the source that carries the feature; while the source has no such object NOTHING depends on the pick: the form is exactly what the CR says, and no `bodyFromPicks` key is sent. Inside the block, `from` is the list (relative to the block) with one entry per language. The entry whose `language` is the viewer's is chosen (same tag, else same primary language: `it` meets `it-IT`), else the entry of the language `fallbackLanguage` names, else none. An entry is never chosen as "the first one". A list that is missing from the block means the thing is not offered: its checkbox is left out of the form (top-level fields only).
- **Short and long.** A text with no line break and at most 300 characters is SHORT: it IS the checkbox label, which a screen reader says as the box's own name, so what is ticked is exactly the text that is stored with its version. Anything else is LONG: it stands open above the box in a labelled, focusable scroll area (a region read before the box, which the box names as its description), with a neutral sentence beside the tick. An empty line starts a paragraph and a single line break stays a line break; the text is drawn as plain text, never markup. A text in another language than the viewer's carries its own `lang` and a small line says so.
- **A source that gave nothing.** When the source itself could not be read (no answer, an error, not JSON), every checkbox with `fromPick` is left out, and nothing of the form's own stands in for a text it did not get: in their place stands the reason as plain text with a Try again button. When the source comes back the boxes are drawn and what was typed has stayed. A form without `sourcePicks` is exactly as written. With `submitNeedsSource` the Submit button is also disabled with the same reason.
- **A link with the text.** `sourceLink: { text, from, href }` on a checkbox with `fromPick` draws one link on its own line under the text. `from` names the field of the CHOSEN entry that holds the address, so text and address always come from the same entry (also when the text is the fallback language's). That address wins over `href`, which is used only when the entry has no such field. Only an `https` address is drawn as a link (the entry's and `href` alike); an address that is there but is not https draws none, and with no address at all there is no link.
- **No link, no form.** `withoutLinkResult` on a checkbox is a Result (the shape of `submitPost.requiresExtras.result`) that stands in place of the form when that checkbox, as it is finally drawn, has no link: with a `sourceLink`, no https address from the chosen entry's `from` field or from `href`; otherwise no `link` with an address and its words. It is decided once the source was read, with the same function that decides the link, so the two cannot disagree; while the source is loading, or could not be read, nothing is decided (the reason and Try again stand as above). It is announced like the Result of a sent form. Use it where a tick only means something with the notice it refers to. A wizard trail on the same page (a Steps with `hideWhenFormNotOffered`) goes with the form: nothing was started, so there is no step to show; so does a Markdown with the same field. The same holds for a form the page was opened without the extras for (`submitPost.requiresExtras`). A Result after a submit does not hide it.
- **What is sent.** `bodyFromPicks` adds body keys whose value is a field of the chosen entry (`onlyWhenChecked` names a checkbox that must be ticked for the key to be sent). The value is the one of the entry that is drawn.
- **A tick belongs to its text.** When the text a checkbox draws changes (the source arrived after the first draw, was read again, or the viewer changed language) the box is unticked.
- **`changedSource`.** For an answer that says what the form showed has changed: exactly the named fields (`namesFrom`, renamed by `fieldMap`) are cleared with `fieldMessage` under them, every other value is kept, the source is read again (bypassing what the page holds), and `alert` is shown above the buttons. The entry is chosen like any other (`when`: decide by a code and the names, not by a message).

## `submitPost.bodyViewerLanguage`: the visitor's language, when the service supports it

```yaml
publicSource: { path: /service/api/v1/config }   # answers { "languages": ["en", "it-IT"] }
submitPost:
  path: /service/api/v1/requests
  bodyViewerLanguage: { key: language, whenListedIn: languages }
```

The request carries the language the page is shown in only when the source lists it at the dotted path `whenListedIn`, a plain list of language tags. The same tag is chosen, else one with the same primary language, and the list's own spelling is sent (`it-IT` for a page shown in `it`). With no list, a source that could not be read or has not answered yet, or a list without the language, the key is left out: a service that does not know the key never gets it. A form field of the same name is replaced; a `bodyExtras` key of the same name wins.

When a request that carried the key is answered 400, the source is read again (what was read before stays if that fails). Nothing is sent by itself and what was typed stays: the next press sends without the key if the service no longer lists the language.

## Implementation

`../src/widgets/Form/`: `fieldConfig.ts` writes the lists on the schema nodes they name (the
internal keys of `fieldKeys.ts`, removed from any incoming schema); `fieldOptions.ts` (the spec,
the RESTAction answer, the option registry), `useFieldOptions.ts` (the fetch),
`OptionsInput.tsx` (the control), `fieldDependencies.ts` (references, cycles, clearing),
`visibleWhen.ts`, `schemaRules.ts` (constraint rules), `FreeObjectListInput.tsx`, and
`SchemaFields.tsx`, which picks the control per node.
