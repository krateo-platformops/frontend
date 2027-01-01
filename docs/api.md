---
type: API
title: frontend — api
description: The contract frontend exposes — the 47 owned widget CRDs (widgets.templates.krateo.io/v1beta1), the shared widget spec model, and the HTTP surface the container serves.
resource: widgets.templates.krateo.io
tags: [crds, widgets, api]
timestamp: 2026-08-07T00:00:00Z
---

# API

## Owned CRDs — the widget catalog

frontend owns the **52 widget CRDs** in group `widgets.templates.krateo.io`, version
`v1beta1` — one per widget kind (Alert, Badge, BarChart, Breadcrumb, Button,
ButtonGroup, Card, Checkbox, Col, Collapse, DatePicker, Descriptions, Divider, Dropdown,
Filters, Flex, FlowChart, Form, Image, Input, InputNumber, Layout, LineChart, **Listy**,
Markdown, Menu, PageHeader, Paragraph, PieChart, Progress, QRCode, Radio, RangePicker,
Result, Row, Segmented, Select, Slider, Statistic, Steps, Switch, Table, Tabs, Tag, Theme, Timeline, Tree,
Upload, YamlViewer). The
plural is the lowercase kind (`buttons`, `flexes`, `listies`, …). The list widget's kind
is `Listy` because Kubernetes reserves `List`.

- **Shipped** as the [`frontend-crds` chart](../helm/frontend-crds/templates/)
  (`oci://ghcr.io/krateo-platformops/charts/frontend-crds`).
- **Generated** from each widget's `ui/src/widgets/<Kind>/<Kind>.schema.json` via
  `crdgen/` — the schema, the TypeScript types and the CRD all come from one source
  (see [release](./release.md) for the sync pipeline).
- **Per-kind reference** (every `widgetData` property, generated):
  [ui/docs/widgets-api-reference.md](../ui/docs/widgets-api-reference.md).

The same chart also ships one CRD that is **not** a widget: `Builder`
(`builders.templates.krateo.io/v1alpha1`, hand-written at
[templates/builders/Builder.yaml](../helm/frontend-crds/templates/builders/Builder.yaml)).
A Builder declares a builder, such as the Portal or Blueprint Builder, and names the code
plugins the frontend ships. See [ADR 0001](./adr/0001-builders-as-crs.md). Nothing reads
it yet.

**The texts of a Builder** can be translated like a widget's. Beside each text a person sees (`spec.label`, a start
field's `label`, `help` and `placeholder`, the guide's `title` and each step's `title` and `description`) an optional
`<field>Key` names a message of the frontend's catalog: `labelKey`, `helpKey`, `placeholderKey`, `titleKey`,
`descriptionKey`. The text written in `<field>` is shown when there is no key or the catalog does not know it, so a
Builder with no keys reads as written. A Builder carrying keys needs a frontend and `frontend-crds` of 1.8.255 or later:
an older CRD drops the keys, and an older frontend refuses a field it does not know.

### The shared widget spec model

Every widget `spec` has the same five properties (full semantics:
[ui/docs/docs.md](../ui/docs/docs.md)):

| Property | Meaning |
|---|---|
| `widgetData` | The kind-specific, antd-faithful display/behavior props (validated by the CRD). |
| `widgetDataTemplate` | `forPath`/`expression` (jq) overrides computed at resolve time from `apiRef` results. |
| `apiRef` | `name`/`namespace` of a snowplow `RESTAction` feeding the templates. |
| `resourcesRefs` | `items:` — referenced widgets/resources (`id`, GVR, `name`, `namespace`, `verb`), RBAC-resolved per user. |
| `resourcesRefsTemplate` | `iterator`/`template` (jq) to populate `resourcesRefs` dynamically. |

Widgets are **resolved, not reconciled**: applying one stores inert spec; snowplow's
`GET /call` computes its `status` (widgetData + resolved refs + actions) on demand for
the requesting user. There is no frontend controller.

## HTTP surface

The container itself exposes no application API — it serves the static SPA (nginx,
`try_files` fallback on the chart's `service.port`) and reverse-proxies `/agentiko/*`
(and `/autopilot/*`, until Agent `autopilot` is retired) to the kagent A2A endpoint on the same origin, forwarding the caller's Bearer. With
`agentgateway.enabled` the rail calls the agent gateway directly instead and this proxy is
unused. The portal's data plane is entirely
**consumed** upstream APIs (authn `/strategies`, snowplow `/call` + `/refreshes`,
events `/events` + `/notifications`) — contracts in
[ui/docs/behavior.md](../ui/docs/behavior.md).

## Related CRDs (consumed, not owned)

`RESTAction` (`templates.krateo.io/v1`) is owned by snowplow; widgets reference it via
`apiRef` ([ui/docs/restactions.md](../ui/docs/restactions.md)). The optional provenance
feature writes `AuditRecord` CRs (`audit.krateo.io/v1alpha1`) whose CRD ships with the
portal blueprint, not with this repo, but only against a snowplow that does not list
`call.provenance` on `/capabilities`; against one that does, it sends the
`X-Krateo-Provenance` header on the write instead.
