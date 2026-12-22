---
type: API
title: frontend — widgets API reference
description: Generated per-widget reference of every widget kind's widgetData schema; regenerated from src/widgets/*/*.schema.json by `npm run update-readme-widgets`.
resource: oci://ghcr.io/krateo-platformops/charts/frontend-crds
tags: [widgets, generated]
timestamp: 2026-08-07T00:00:00Z
---

# Widgets API reference

Generated from each widget's `src/widgets/<Kind>/<Kind>.schema.json` (the CRD source of
truth) by `npm run update-readme-widgets` — do not edit the section below by hand; the
generator preserves this header and rewrites everything from the `## Widgets

List of implemented widgets:

### Alert

Alert displays an inline contextual message

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| title | yes | the alert title. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"). Never a time formatted in jq: it is in UTC, and an age is frozen in snowplow's cache. | string |
| titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| description | no | the alert detail text. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"). Never a time formatted in jq: it is in UTC, and an age is frozen in snowplow's cache. | string |
| descriptionParams | no | the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown. | object |
| descriptionKey | no | the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it. | string |
| type | no | the alert severity | `success` \| `info` \| `warning` \| `error` |
| showIcon | no | whether to show the severity icon | boolean |
| banner | no | render as a full-width banner | boolean |
| closable | no | whether the alert can be dismissed | boolean |
| compact | no | a denser alert: tighter padding and a smaller icon, with the description on the title's line, after a dot, when it fits, and under the title when it does not. Unset, the alert is drawn as ever. | boolean |
| tag | no | a short reason drawn beside the title as a tag in the alert's own type colour, for example `CrashLoopBackOff`. Omit it for no tag. | string |
| tagParams | no | the values for the placeholders of the message `tagKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tagKey`; if the message needs a value that is not here, `tag` is shown. | object |
| tagKey | no | the i18n message key for `tag`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tag` is shown, so keep writing it. | string |
| details | no | the full message, folded inside the alert under a collapsed "Details" disclosure; plain text, line breaks kept. Omit it for no disclosure. | string |
| detailsParams | no | the values for the placeholders of the message `detailsKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `detailsKey`; if the message needs a value that is not here, `details` is shown. | object |
| detailsKey | no | the i18n message key for `details`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `details` is shown, so keep writing it. | string |
| actions | no | buttons drawn inside the alert, at its end: each entry names a widget (a Button) in spec.resourcesRefs, so its action, its confirmation and its denied state are the Button's own. An entry the caller may not use draws nothing. Omit it for no buttons. | array |
| actions[].resourceRefId | yes | Handle of the Button to render here, matching an `id` in spec.resourcesRefs. | string |
| actionsPlacement | no | with `actions`: where the buttons sit. auto (default): at the alert's end beside the text, and on a row of their own under the text, left-aligned and wrapping, when the alert's own container is narrower than about 480px (a side column, a drawer), where beside the text they left the description a word per line. end: always at the end. below: always under the text. | `auto` \| `end` \| `below` |
| detailsLabel | no | the text of the button that opens `detailsItems`. Omit it for "Details". | string |
| detailsLabelKey | no | the i18n message key for `detailsLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `detailsLabel` is shown, so keep writing it. | string |
| detailsLabelParams | no | the values for the placeholders of the message `detailsLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `detailsLabelKey`; if the message needs a value that is not here, `detailsLabel` is shown. | object |
| detailsItems | no | a "Details" disclosure under the text, holding a list: closed until opened, reached and toggled by keyboard. Each item is a line of text, and a link when it has an `href`. Use it for the long tail a sentence points at (the resources that have no health signal) and not for the sentence itself. Omit it for no disclosure. | array |
| detailsItems[].text | yes | the item's text | string |
| detailsItems[].textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| detailsItems[].textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| detailsItems[].href | no | where the item goes: a path of this portal opens in the same tab through the router; anything else opens in a new tab. Omit it for plain text. | string |
| rows | no | short lines drawn inside the alert's box under the description, as a compact list, one per entry; plain text. The widget has no length limit of its own, the page decides how many to send. Omit it for no list. | array |
| rowItems | no | the same lines as `rows`, each as an object so its text can be a catalog message: `text` is the line (the English fallback), `textKey` the i18n message key for it and `textParams` the values for its placeholders. Drawn in the same list, after any `rows`, with the same `rowsMonospace` and `rowsFold`. Omit it to use `rows`. | array |
| rowItems[].text | yes | the line, plain text | string |
| rowItems[].textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| rowItems[].textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| rowsMonospace | no | draw the rows in the monospace font, for paths, keys and other identifiers. Default false. | boolean |
| rowsFold | no | fold the rows under a disclosure button with this label instead of drawing them straight away. Omit it and the rows are always shown, with no disclosure. The page decides when to fold; the widget has no threshold. | object |
| rowsFold.label | yes | the disclosure button's text, for example `Show the 14 fields` | string |
| rowsFold.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| rowsFold.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| rowsFold.open | no | whether the rows start expanded. Default false. | boolean |


[Examples](../src/examples/widgets/Alert/Alert.example.yaml)

---

### Badge

Badge shows a small count or status dot

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| count | no | the number shown in the badge | integer |
| text | no | the text shown next to a status dot | string |
| textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| status | no | the status style | `success` \| `processing` \| `default` \| `error` \| `warning` |
| showZero | no | whether to show the badge when count is zero | boolean |
| dot | no | render a dot instead of a count | boolean |


[Examples](../src/examples/widgets/Badge/Badge.example.yaml)

---

### BarChart

BarChart wraps the @ant-design/charts Column component (AntV G2 — vertical bars). It mirrors that library's data + field-mapping API.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| data | yes | chart data records (G2 `data`) | array |
| xField | yes | field mapped to the category axis (G2 `xField`) | string |
| yField | yes | field mapped to the value axis (G2 `yField`) | string |
| xTimeUnit | no | When set, `xField` values are UNIX epoch SECONDS, one bar per bucket in the order sent, labelled in the VIEWER's time zone as all text is: 'hour' -> the clock ('14:00'), the day named where it changes ('25 Nov', or '25 Nov, 01:00' when the bucket is not at midnight); 'day' -> the day ('24 Nov'; '31 Dec 2025' in another year). The tooltip gives the bar's full date with the zone ('Tue 24 November 2026, 14:00:00 (UTC+1)'). Use this instead of server-side strftime, which is UTC: a chart an hour apart from the text beside it. | `hour` \| `day` |
| legendLabels | no | the text shown for each series (the `colorField` values), in the viewer's language: in the legend and as the series name in the tooltip. A series with no entry is shown as the data names it. The data and `colorMap` keep the raw value. | array |
| legendLabels[].value | yes | the `colorField` value this entry words, as the data carries it | string |
| legendLabels[].label | yes | the text shown for it | string |
| legendLabels[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| legendLabels[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| xLabels | no | the text shown for each x category, in the viewer's language: on the axis ticks and as the tooltip title. An x value with no entry is shown as the chart formats it. The data keeps the raw value. | array |
| xLabels[].value | yes | the data's own value this entry words | string |
| xLabels[].label | yes | the text shown for it | string |
| xLabels[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| xLabels[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| partialLabel | no | the mark of the slot still filling (`slotField` = partial), in the viewer's language: written over the slot and after its tooltip value. Omit it for "so far". | string |
| partialLabelKey | no | the i18n message key for `partialLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `partialLabel` is shown, so keep writing it. | string |
| partialLabelParams | no | the values for the placeholders of the message `partialLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `partialLabelKey`; if the message needs a value that is not here, `partialLabel` is shown. | object |
| missingLabel | no | the mark of a slot with no data (`slotField` = missing), in the viewer's language: named in the legend under the chart and as the start of the band's tooltip title. Omit it for "No data". | string |
| missingLabelKey | no | the i18n message key for `missingLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `missingLabel` is shown, so keep writing it. | string |
| missingLabelParams | no | the values for the placeholders of the message `missingLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `missingLabelKey`; if the message needs a value that is not here, `missingLabel` is shown. | object |
| slotField | no | The row field that says a slot is not a whole measurement: `partial` for the slot still filling (the one that holds now), `missing` for a slot where nothing was recorded (send its value as null, never 0). Any other value, or none, is a whole slot. A bar still filling is drawn as a faint fill inside a dashed outline in its series colour, and its hover value ends 'so far'; a slot with no data draws no bar but a hatched band (the legend names it 'no data', the plot carries no word), whose hover reads 'No data · 25 Nov, 09:00 to 10:00'. A legend entry 'no data' is added under the chart only when such a slot is drawn; the bar still filling carries 'so far' itself, so the legend has no entry for it. A band is drawn only where every series of the slot has no data. Independently of this field, a measured 0 (in a slot that is not missing) is a 2px hairline on the baseline in the neutral grey, so a zero reads as measured and is never painted in a series colour. | string |
| colorField | no | field mapped to color / series (G2 `colorField`) | string |
| colorMap | no | map each colorField category to a Krateo palette colour name (e.g. {"Created":"cyan"}); sets the G2 color scale domain/range so the bars render in the brand colour, not G2's default blue palette | object |
| stack | no | stack series sharing an x value (G2 `stack`) | boolean |
| group | no | group series side-by-side at each x value (G2 `group`) | boolean |
| legend | no | show the legend; false hides it (G2 `legend`) | boolean |
| title | no | chart title (G2 `title`) | string |
| titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| height | no | fixed height in px (G2 `height`); omit to autofit | integer |
| scale | no | G2 per-channel scale config (G2 `scale`), e.g. {"y":{"zero":true,"nice":true,"domainMin":0,"domainMax":3,"tickCount":4}}. domainMax is the top of the axis as written: a value above it is drawn past the top of the plot, so set it from the data (at or above the largest value), e.g. in the widgetDataTemplate. | object |
| axis | no | G2 per-channel axis config (G2 `axis`), e.g. {"x":{"tickCount":6},"y":{"tickCount":4}} Text inside it follows the viewer's language: a `titleKey`, `textKey` or `labelKey` beside the `title`, `text` or `label` it names is a catalog key, shown instead of the literal when the catalog has an entry (the literal stays as the fallback). | object |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |


[Examples](../src/examples/widgets/BarChart/BarChart.example.yaml)

---

### Breadcrumb

Breadcrumb wraps the Ant Design Breadcrumb component: an ordered list of crumbs, each an optional link.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| items | yes | antd Breadcrumb `items` | array |
| items[].title | yes | crumb label (antd Breadcrumb ItemType.title) | string |
| items[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| items[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| items[].href | no | optional link target (antd Breadcrumb ItemType.href) | string |
| separator | no | antd Breadcrumb `separator` (default "/") | string |


[Examples](../src/examples/widgets/Breadcrumb/Breadcrumb.example.yaml)

---

### Button

Button represents an interactive component which, when clicked, triggers a specific business logic defined by its `clickActionId`

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| actions | yes | the actions of the widget | object |
| actions.rest | no | rest api call actions triggered by the widget | array |
| actions.rest[].id | yes | unique identifier for the action | string |
| actions.rest[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| actions.rest[].target | no | builds the object this action writes to from the row it was fired on, so ONE row action serves a list of mixed kinds (Pause on every row of the Compositions list). Each value is text with `${field}` placeholders of the row (a Table or Listy row action; the fields are the row's own values). Without a `resourceRefId` the target is the whole destination: give it a `verb` and the action's own `payload` (no ref is declared, so there is nothing for snowplow to filter on a placeholder). With one, the ref's verb and payload are used and only its path is replaced by the target. A row on which any placeholder has no plain value gets NO action (it is not drawn), and if one is fired anyway nothing is sent and the person is told: a write never goes to a half-built target. Confirmations (including typeToConfirm), `disabledWhenKey` and `disabledReason` work unchanged, and the write is made with the caller's own permissions. | object |
| actions.rest[].target.verb | no | the write's verb when the action names no `resourceRefId`. With a `resourceRefId` it is ignored: the ref's verb is used. | `POST` \| `PUT` \| `PATCH` \| `DELETE` |
| actions.rest[].target.apiVersion | yes | the object's apiVersion, e.g. `${apiVersion}` (`group/version`, or `v1` for the core group) | string |
| actions.rest[].target.resource | yes | the object's plural resource name, e.g. `${resource}` | string |
| actions.rest[].target.name | yes | the object's name, e.g. `${name}` | string |
| actions.rest[].target.namespace | no | the object's namespace, e.g. `${namespace}`. Leave it out for a cluster-scoped object. | string |
| actions.rest[].target.subresource | no | optional: a SUBRESOURCE of the object, e.g. `status`, so a write that must go to the subresource (approving or revoking an object by a PATCH on its `status`) reaches it. Passed to snowplow's `/call` as the `subresource` query parameter, which bypasses the cache for it. One path segment: lowercase letters, digits and `-`, starting and ending with a letter or digit (no `/`, `?`, `#` or `%`); anything else makes the target unbuildable and nothing is sent. A step-up policy that gates the write must name it `<resource>/<subresource>` (e.g. `grants/status`); one that names only `<resource>` does not cover it. Unset: no subresource, the write goes to the object as it always did. | string |
| actions.rest[].requireConfirmation | no | whether user confirmation is required before triggering the action | boolean |
| actions.rest[].confirmation | no | the words of the confirmation this action opens before it runs, written for the person deciding. It does not add a dialog: it changes the words of the one write confirmation that opens anyway (every POST, PUT, PATCH and DELETE, and a read-only action with requireConfirmation). When set, that dialog shows this title, message, optional alert and OK label, and folds its own technical facts (verb, resource, cluster, namespace and the YAML it will send) under a collapsed "What will be sent" disclosure. Without it, the dialog shows those facts as its body. Like any widgetData field it can be filled from widgetDataTemplate (forPath: actions.rest[0].confirmation). | object |
| actions.rest[].confirmation.title | yes | the dialog title: a question naming what will happen, e.g. "Uninstall my-blueprint?" | string |
| actions.rest[].confirmation.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.rest[].confirmation.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.rest[].confirmation.message | yes | one or two sentences under the title saying what the action does, e.g. "This removes the blueprint my-blueprint from the Platform." | string |
| actions.rest[].confirmation.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| actions.rest[].confirmation.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| actions.rest[].confirmation.alert | no | an antd Alert under the message, for what the person should know before confirming (e.g. the compositions created from a blueprint). Leave it out when there is nothing to say. | object |
| actions.rest[].confirmation.alert.type | yes | the Alert's type: warning (amber), info or error | `warning` \| `info` \| `error` |
| actions.rest[].confirmation.alert.message | yes | the Alert's text, e.g. "1 composition was created from it." | string |
| actions.rest[].confirmation.alert.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| actions.rest[].confirmation.alert.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| actions.rest[].confirmation.alert.items | no | the objects the Alert is about, one line each under its text | array |
| actions.rest[].confirmation.alert.items[].label | yes | the object's name | string |
| actions.rest[].confirmation.alert.items[].href | no | where the label links to; it opens in a new tab, so the confirmation stays open | string |
| actions.rest[].confirmation.alert.items[].tag | no | a short neutral tag after the label, e.g. the object's own state word (Ready, Paused) | string |
| actions.rest[].confirmation.alert.items[].tagParams | no | the values for the placeholders of the message `tagKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tagKey`; if the message needs a value that is not here, `tag` is shown. | object |
| actions.rest[].confirmation.alert.items[].tagKey | no | the i18n message key for `tag`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tag` is shown, so keep writing it. | string |
| actions.rest[].confirmation.changes | no | the form values this confirmation lists as old to new, one line each, so the person sees what a Save changes. Each entry names a field of the submitting Form and the words the person knows it by. The Form fills `from` (what the form opened with) and `to` (what is being saved) when it submits, and the dialog lists only the entries whose value changed. An action no Form submits has no form values, so lists nothing. | array |
| actions.rest[].confirmation.changes[].name | yes | the Form field's name: the key the Form collects the value under | string |
| actions.rest[].confirmation.changes[].label | yes | what the person calls the field, e.g. "Primary colour" | string |
| actions.rest[].confirmation.changes[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| actions.rest[].confirmation.changes[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| actions.rest[].confirmation.changes[].from | no | filled in by the Form, not authored: the value the form opened with; empty when the field had none | string |
| actions.rest[].confirmation.changes[].to | no | filled in by the Form, not authored: the value being saved; empty when the field is now empty | string |
| actions.rest[].confirmation.typeToConfirm | no | asks the person to type a name before the OK button is enabled, so a destructive action cannot be confirmed by habit. The dialog shows an input labelled with the name to type; OK stays disabled until the typed text equals `value` exactly (surrounding spaces are ignored, capitals count). The dialog's own words come from the catalog, not from here. `value` may contain `${field}` placeholders, filled at click time from the row the action was fired on (Table and Listy rowActions) or from the submitting Form's values, so one action serves every row; a field that holds a list is said the way a person would ("a, b and c", "a, b, c and 4 more", "none"), never as JSON; the same `${field}` placeholders work in this confirmation's title, message, alert and OK label, and in the values of its `...Params`. If a placeholder in `value` cannot be filled, the action does not run and the person is told so: the gate is never dropped. | object |
| actions.rest[].confirmation.typeToConfirm.value | yes | the exact text the person must type, e.g. the object's name, or `${name}` to take it from the clicked row | string |
| actions.rest[].confirmation.okLabel | yes | the OK button's label: the verb the action performs, e.g. "Uninstall". The button is danger-styled when the write deletes, as without a confirmation | string |
| actions.rest[].confirmation.okLabelParams | no | the values for the placeholders of the message `okLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okLabelKey`; if the message needs a value that is not here, `okLabel` is shown. | object |
| actions.rest[].confirmation.okLabelKey | no | the i18n message key for `okLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okLabel` is shown, so keep writing it. | string |
| actions.rest[].errorMessage | no | a message that will be displayed inside a toast in case of error | string |
| actions.rest[].errorMessageParams | no | the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown. | object |
| actions.rest[].errorMessageKey | no | the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it. | string |
| actions.rest[].errorMessageCases | no | what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change. | array |
| actions.rest[].errorMessageCases[].status | no | the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status. | string |
| actions.rest[].errorMessageCases[].when | no | a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone. | string |
| actions.rest[].errorMessageCases[].key | yes | the i18n message key of the sentence to show, as `<area>.<widget>.<field>`. | string |
| actions.rest[].errorMessageCases[].params | no | the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives. | object |
| actions.rest[].errorMessageCases[].fallback | no | the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`. | string |
| actions.rest[].fanOutPath | no | name of an ARRAY field in the submitted values: the action fans out into ONE ordered write per element (for each write, that field is replaced by the single element before payload/payloadToOverride interpolation). The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics); onEventNavigateTo is not supported on a fan-out action | string |
| actions.rest[].ops | no | ordered list of DISTINCT writes applied as ONE gated set (e.g. one Form submit creating a Role AND its RoleBinding): each op resolves its OWN resourceRefId (verb + path + payload base) and builds its OWN payload/payloadToOverride against the SAME submitted values. The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics). Mutually exclusive with fanOutPath; onEventNavigateTo is not supported on a multi-op action. The action's own top-level payload/payloadToOverride are IGNORED when ops is present and its top-level resourceRefId is ignored for dispatch (it must still name a valid resource ref — point it at the first op's) | array |
| actions.rest[].ops[].resourceRefId | yes | the identifier of the resource ref this op targets: its verb (must be mutating), path and payload base | string |
| actions.rest[].ops[].fanOutPath | no | name of an ARRAY field in the submitted values: this op expands into ONE write per element, in the array's order (for each write that field is replaced by the single element before payload/payloadToOverride interpolation), e.g. one DELETE per access grant beside the DELETE of the user. An array with nothing in it adds no write. Absent: the op is one write. Not the action's own top-level fanOutPath, which stays exclusive with ops | string |
| actions.rest[].ops[].payload | no | static payload sent with this op's request | object |
| actions.rest[].ops[].payloadToOverride | no | list of this op's payload fields to override dynamically (values interpolate against the same submitted values as every other op) | array |
| actions.rest[].ops[].payloadToOverride[].name | yes | name of the field to override | string |
| actions.rest[].ops[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| actions.rest[].successMessage | no | a message that will be displayed inside a toast in case of success | string |
| actions.rest[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| actions.rest[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| actions.rest[].verify | no | makes the action check that a write really took effect, for a server that answers 2xx while silently ignoring part of the request (a CRD that prunes a field it does not know, say). A `${…}` jq expression evaluated after a 2xx over the same input as `successMessage`: the object the server answered is `.response`, the request body is `.json`. The check passes only when the result is exactly `true`; `false`, any other value, or an expression that fails to evaluate is a failed check. Write a comparison (`==`, `!=`, `and`, `//`), never an expression that returns text: the answer is read as JSON, so the text "true" would also read as true. Wanting a field set: `${ .response.spec.disabled == true }`; wanting it false or removed: `${ (.response.spec.disabled // false) != true }`. When the check fails the person gets a WARNING with `verifyFailedMessage` instead of the success toast, and nothing that follows only a success (navigating away, closing the form) happens; the page is refreshed as after any write. Applies to a single write: it is refused with `ops`, `fanOutPath` or `onEventNavigateTo`. | string |
| actions.rest[].verifyFailedMessage | no | what the warning says when `verify` fails. Unset: a generic text saying the write was accepted but the change did not take effect. Like `successMessage` it may be a `${…}` jq expression. | string |
| actions.rest[].verifyFailedMessageKey | no | the i18n message key for `verifyFailedMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `verifyFailedMessage` is shown, so keep writing it. | string |
| actions.rest[].verifyFailedMessageParams | no | the values for the placeholders of the message `verifyFailedMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `verifyFailedMessageKey`; if the message needs a value that is not here, `verifyFailedMessage` is shown. | object |
| actions.rest[].confirmAgentOnly | no | for a write to the person's OWN preferences (their saved layout, say): a click the person makes writes at once, with no write confirmation, because they just chose it on the page. The same action pressed on their behalf by an agent (Agentiko) keeps the standard write confirmation, with the words of `confirmation`. The write is audited either way, and carries no confirmation id when nobody confirmed it. Leave it unset for anything that is not the person's own setting. | boolean |
| actions.rest[].undo | no | makes the success toast carry an Undo button. Pressed, it sends the SAME request again (same target, verb and payload) with the fields of `restore` put back, so it undoes what the action replaced: give it the values as they were, which a widgetDataTemplate fills from the data (forPath: actions.rest[0].undo.restore). The values are literal text, never `${…}`. The toast stays for ten seconds, or until Undo is pressed. Undo is a write like any other: it is audited and, unless the action sets `confirmAgentOnly`, it asks for the standard write confirmation. | object |
| actions.rest[].undo.label | no | the Undo button's text. Absent, "Undo". | string |
| actions.rest[].undo.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| actions.rest[].undo.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| actions.rest[].undo.restore | yes | the payload fields the undo puts back, each as it was before the action | array |
| actions.rest[].undo.restore[].name | yes | path of the field in the request body | string |
| actions.rest[].undo.restore[].value | yes | the field's value as it was, as literal text | string |
| actions.rest[].onSuccessNavigateTo | no | url to navigate to after successful execution | string |
| actions.rest[].onSuccessSetExtras | no | extras the page's other widgets read, set from the answer once the write succeeded: key -> a `${…}` jq expression over the same input as `successMessage` (the object the server answered is `.response`, the request body is `.json`), or plain text kept as written. They live in this page's memory only: never in the address bar or the history, never stored, and they ride in the body of the sibling widgets' reads, not their URL. A value that is a string, number or boolean is kept as text; anything else is kept as its JSON text. Each value is cut at 512 characters and at most 16 keys are kept, so put a flag or a short message here and a long result in a stored object the sibling reads. A sibling reads them as `.<key>` in its `widgetDataTemplate` (snowplow merges extras into the top level of the template data, and a key the data already has wins over an extra of the same name, so choose names the page's RESTActions do not use); setting one reloads every widget on the page. `slice` and `error` are refused, and so is any name a RESTAction on the page uses as a stage name or `errorKey` (snowplow answers that read with a 400): give the keys a distinctive prefix, such as `probe` Leaving the page clears them all, and a Form's `clearExtrasOnEdit` clears chosen ones when a value is edited. Nothing is set when the write fails (see `onErrorSetExtras`). Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| actions.rest[].onErrorSetExtras | no | the same as `onSuccessSetExtras`, for a write the server refused: key -> a `${…}` jq expression over the error body as `.response` (and the request body as `.json`), or plain text. Lets a sibling widget show why a probe failed. A transport failure with no answer sets nothing. Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| actions.rest[].onEventNavigateTo | no | conditional navigation triggered by a specific event | object |
| actions.rest[].onEventNavigateTo.eventReason | yes | identifier of the awaited event reason | string |
| actions.rest[].onEventNavigateTo.url | yes | url to navigate to when the event is received | string |
| actions.rest[].onEventNavigateTo.timeout | no | the timeout in seconds to wait for the event | integer |
| actions.rest[].onEventNavigateTo.reloadRoutes | no | Re-fetch the route table before navigating. Set it when the action creates its own destination — publishing a new page, for example — so the route exists by the time the navigation happens. | boolean |
| actions.rest[].onEventNavigateTo.loadingMessage | no | message to display while waiting for the event | string |
| actions.rest[].onEventNavigateTo.loadingMessageParams | no | the values for the placeholders of the message `loadingMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `loadingMessageKey`; if the message needs a value that is not here, `loadingMessage` is shown. | object |
| actions.rest[].onEventNavigateTo.loadingMessageKey | no | the i18n message key for `loadingMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `loadingMessage` is shown, so keep writing it. | string |
| actions.rest[].type | yes | type of action to execute | `rest` |
| actions.rest[].headers | yes | array of headers as strings, format 'key: value' | array |
| actions.rest[].payload | no | static payload sent with the request | object |
| actions.rest[].payloadToOverride | no | list of payload fields to override dynamically | array |
| actions.rest[].payloadToOverride[].name | yes | name of the field to override | string |
| actions.rest[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| actions.rest[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.rest[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.copy | no | copy-to-clipboard actions: copy a value the page holds, with a toast that says so. Fire one from a Button (`clickActionId`) or a Table or Listy row action (`rowActions[].actionId`); nothing is sent to the server. | array |
| actions.copy[].id | yes | unique identifier for the action | string |
| actions.copy[].type | yes | type of copy action | `copy` |
| actions.copy[].text | yes | the exact text to put on the clipboard (a manifest, a command, a URL, an id). Fill it from data like any widgetData field (widgetDataTemplate, forPath: actions.copy[0].text). On a row action it may carry `${field}` placeholders, filled from the row the action was fired on; a placeholder with no plain value (missing, or a list) copies nothing and says so, never a half-filled text. | string |
| actions.copy[].successMessage | no | what the toast says once the text is copied. Unset: "Copied to the clipboard." | string |
| actions.copy[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| actions.copy[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| actions.navigate | no | client-side navigation actions | array |
| actions.navigate[].id | yes | unique identifier for the action | string |
| actions.navigate[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.navigate[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.navigate[].path | no | the identifier of the route to navigate to | string |
| actions.navigate[].pathValueKey | no | the key of a field of the row this action is fired from whose WHOLE value is the destination: an external URL (a change request, a ticket) or a route the server built. Used in place of `path`, so a `${field}` placeholder is not read as an expression. Only an http(s) URL (opened in a new tab with `noopener noreferrer`) or an in-app route (starts with a single `/`) is followed; any other value (`javascript:`, `data:`, `//host`), an empty one, or an action fired from no row is refused with one sentence and goes nowhere. Wins over `path` when both are set. | string |
| actions.navigate[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| actions.navigate[].requireConfirmation | no | whether user confirmation is required before navigating | boolean |
| actions.navigate[].type | yes | type of navigation action | `navigate` |
| actions.openDrawer | no | actions to open side drawer components | array |
| actions.openDrawer[].id | yes | unique identifier for the drawer action | string |
| actions.openDrawer[].type | yes | type of drawer action | `openDrawer` |
| actions.openDrawer[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| actions.openDrawer[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| actions.openDrawer[].size | no | drawer size to be displayed | `default` \| `large` |
| actions.openDrawer[].title | no | title shown in the drawer header | string |
| actions.openDrawer[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.openDrawer[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.openDrawer[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| actions.openDrawer[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.openDrawer[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.openModal | no | actions to open modal dialog components | array |
| actions.openModal[].id | yes | unique identifier for the modal action | string |
| actions.openModal[].type | yes | type of modal action | `openModal` |
| actions.openModal[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| actions.openModal[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| actions.openModal[].title | no | title shown in the modal header | string |
| actions.openModal[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.openModal[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.openModal[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| actions.openModal[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.openModal[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.openModal[].customWidth | no | the custom width of the value, which should be used by setting the 'custom' value inside the 'size' property | string |
| actions.openModal[].size | no | sets the Modal size, 'default' is 520px, 'large' is 80% of the screen width, 'fullscreen' is 100% of the screen width, 'custom' should be used with the 'customWidth' property | `default` \| `large` \| `fullscreen` \| `custom` |
| color | no | antd Button color (pair with `variant`). NOTE: these are antd's OWN presets, not the Krateo palette — `default`/`primary`/`danger` are not colours at all, and `green`/`blue`/`red`/`orange` render antd's shades, NOT the brand ones a Table column or a Tag would give for the same name. Krateo palette names (`darkBlue`, `gray`, `violet`) are not valid here. | `default` \| `primary` \| `danger` \| `blue` \| `purple` \| `cyan` \| `green` \| `magenta` \| `pink` \| `red` \| `orange` \| `yellow` \| `volcano` \| `geekblue` \| `lime` \| `gold` |
| variant | no | antd Button variant (pair with `color`) | `outlined` \| `dashed` \| `solid` \| `filled` \| `text` \| `link` |
| danger | no | antd Button danger. Design rule C26: set it on a button that DELETES content (Delete, Remove, Discard) | boolean |
| intent | no | Krateo button role, not an antd prop (design rules C26, A4). `dismiss`: the button closes or backs out without deleting anything (Cancel, Close) and is drawn as the neutral default outline; `type`, `color`, `variant` and `danger` are ignored. A button that deletes content uses `danger` instead. `agentiko`: the button opens the Agentiko agent with a seeded prompt (a `?ask=` link; label it `Ask Agentiko →`) and is drawn filled with the Agentiko gradient and mark, or outlined with a lock when the agent is not licensed; `type`, `color`, `variant`, `danger`, `ghost` and `icon` are ignored, except that `type: default` draws it as a secondary, outlined prompt (a starter question beside a page's one primary action) with the mark and the same lock | `dismiss` \| `agentiko` |
| disabled | no | antd Button disabled | boolean |
| disabledReason | no | why the button cannot be used, one plain sentence ("You need edit access to scale this"). Shown only while `disabled` is true: it is drawn on hover and focus beside the button, read as the button's description (a disabled button is a tab stop for that), and takes the place of `tooltip` meanwhile. Build `disabled` and this from data (widgetDataTemplate) so a person who may not act sees the control and the reason instead of a refusal after the click. | string |
| disabledReasonKey | no | the i18n message key for `disabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `disabledReason` is shown, so keep writing it. | string |
| disabledReasonParams | no | the values for the placeholders of the message `disabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `disabledReasonKey`; if the message needs a value that is not here, `disabledReason` is shown. | object |
| block | no | antd Button block (full width) | boolean |
| ghost | no | antd Button ghost | boolean |
| label | no | the label of the button | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| ariaLabel | no | WCAG accessible name for icon-only buttons (no visible label). When the button renders only an icon, the browser needs a text alternative for screen readers. Provide a short human-readable description (e.g. "Delete", "Refresh"). Falls back to the action id when omitted. | string |
| ariaLabelParams | no | the values for the placeholders of the message `ariaLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `ariaLabelKey`; if the message needs a value that is not here, `ariaLabel` is shown. | object |
| ariaLabelKey | no | the i18n message key for `ariaLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `ariaLabel` is shown, so keep writing it. | string |
| icon | no | the icon of the button (font awesome icon name eg: `fa-inbox`) | string |
| iconColor | no | palette color name (e.g. green / orange / red / cyan) applied to the icon independently of the button color — e.g. a leading fa-circle status dot on a filter chip | string |
| shape | no | the shape of the button | `default` \| `circle` \| `round` |
| size | no | the size of the button | `small` \| `middle` \| `large` |
| type | no | the visual style of the button | `default` \| `text` \| `link` \| `primary` \| `dashed` |
| tooltip | no | a short note shown on hover and focus, and read as the button's description. Its main use is a disabled button, to say why it cannot be used ("Personalization isn't enabled on this installation"): a disabled control gets no hover of its own, so the note rides on a wrapper that keeps it. | string |
| tooltipParams | no | the values for the placeholders of the message `tooltipKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tooltipKey`; if the message needs a value that is not here, `tooltip` is shown. | object |
| tooltipKey | no | the i18n message key for `tooltip`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tooltip` is shown, so keep writing it. | string |
| drafts | no | makes the button the way back to a form's browser drafts (a form with a Save draft button keeps them in this browser only): its label says how many there are, and it is not drawn while there are none. Clicking runs `clickActionId` as ever, which opens the form, and the form restores its draft. Counted client-side from this browser's storage; storage that cannot be read counts 0. Absent: the button is drawn with `label` as always. | object |
| drafts.owner | yes | the form's owner (its `initialValues.__owner`): a draft whose key begins with it is counted | string |
| drafts.label | yes | the label in English, an ICU message with `{count}`, e.g. `Your drafts ({count})`: shown when the catalog has no entry for `catalogKey` | string |
| drafts.catalogKey | no | the i18n message key holding the same ICU message in every language, as `<area>.<widget>.<field>`; the viewer's language, else English, else `label` | string |
| clickActionId | yes | the id of the action to be executed when the button is clicked | string |
| mountActionId | no | the id of a READ action (a GET) that runs once, when the button first appears on the page, without a click (fetching something the page should know, for example). A write never runs on mount, with `confirmAgentOnly` or anything else: a page is reached by a link, and a link must not be able to change the cluster. An action that is not a GET, that sets `requireConfirmation`, or whose ref cannot be resolved is not run and is logged. A button with this field and no `label` and no `icon` draws nothing. `clickActionId` is still required: give it the same id | string |


[Examples](../src/examples/widgets/Button/Button.example.yaml)

---

### ButtonGroup

name of the k8s Custom Resource

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| alignment | no | the alignment of the element inside the ButtonGroup. Default is 'left' | `center` \| `left` \| `right` |
| allowedResources | yes | the list of resources that are allowed to be children of this widget or referenced by it | array |
| size | no | antd Space size — spacing between items | `small` \| `middle` \| `large` |
| orientation | no | antd Space orientation | `horizontal` \| `vertical` |
| wrap | no | antd Space wrap | boolean |
| items | yes | the items of the ButtonGroup | array |
| items[].resourceRefId | yes | Handle of the child to render here, matching an `id` in spec.resourcesRefs. | string |


[Examples](../src/examples/widgets/ButtonGroup/ButtonGroup.example.yaml)

---

### Card

Card is a container to display information

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| afterCard | no | children of the card (by `resourceRefId`, among `items`) that render just after the card instead of in its body, in `items` order — one placement, so the reading order is the body, then these. The card and these form a column that takes `centered` and `maxWidth`. On a `brand` + `centered` + `maxWidth` card, at 480px and under the column is one surface the screen's height and these are its last row (inside the card's surface, as the sign-in card's "Need access?" line); on any other card they render after the card at every width. An entry naming no item is ignored | array |
| afterCard[].resourceRefId | yes | the resourceRefId of one of the card's `items` | string |
| allowedResources | no | the resource plurals this container may hold as children. Typed loosely on purpose — the per-widget enums drifted and enforced nothing; containment is checked by the chart lint (design rule X5) against the real widget registry. | array |
| anchorId | no | renders this panel with a DOM id so an in-page `[text](#anchorId)` link (e.g. a summary/table-of-contents Markdown widget) scrolls to it | string |
| collapsedHeight | no | draws the body cut to this height in pixels, fading out at the bottom, with a button that opens it whole (and closes it again). For a body that is useful at a glance but long in full, such as a graph: the reader sees that there is more, and one click shows it. A body no taller than this is drawn whole, with no fade and no button. The header, the extra slot and the footer are never cut. | integer |
| expandLabel | no | the text of the button that opens a body cut by `collapsedHeight`. Absent, "Show all". | string |
| expandLabelParams | no | the values for the placeholders of the message `expandLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `expandLabelKey`; if the message needs a value that is not here, `expandLabel` is shown. | object |
| expandLabelKey | no | the i18n message key for `expandLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `expandLabel` is shown, so keep writing it. | string |
| collapseLabel | no | the text of the button that closes it again. Absent, "Show less". | string |
| collapseLabelParams | no | the values for the placeholders of the message `collapseLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `collapseLabelKey`; if the message needs a value that is not here, `collapseLabel` is shown. | object |
| collapseLabelKey | no | the i18n message key for `collapseLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `collapseLabel` is shown, so keep writing it. | string |
| brand | no | draws the sign-in card's brand: the brand band with the logo across the top of the card (above any `cover`), the sign-in card's radius, elevation and body padding, and the installation line ("to Krateo PlatformOps · <installation>") under the heading of the content — the `title` of a Form in the card — so the line goes with that heading when a Result replaces the form. The logo and the installation's name come from the frontend's own config (`login.logoUrl`, `login.logoAlt`, `login.installationName`), never from the CR | boolean |
| centered | no | centres the card horizontally in its container; with `maxWidth`, a narrow centred column | boolean |
| clickActionId | no | the id of the action to be executed when the panel is clicked | string |
| cover | no | resourceRefId of a widget rendered as the antd Card cover | string |
| extra | no | antd Card extra — content shown top-right of the card header (renamed from `headerRight`). A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"). Never a time formatted in jq: it is in UTC, and an age is frozen in snowplow's cache. | string |
| extraParams | no | the values for the placeholders of the message `extraKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `extraKey`; if the message needs a value that is not here, `extra` is shown. | object |
| extraKey | no | the i18n message key for `extra`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `extra` is shown, so keep writing it. | string |
| extraRefId | no | resourceRefId of a widget (e.g. a Button) rendered top-right of the card header — a real, independently-actioned slot with its own icon/size/navigation, distinct from the plain-text `extra`. Mirrors the `cover`/`footer` widget slots; renders a nested WidgetRenderer, so it does NOT make the whole card the click target the way `extra` + `clickActionId` does. | string |
| extraStatus | no | colour token: antd Badge status for `extraVariant: badge`; antd Tag color for `extraVariant: tag` | `success` \| `processing` \| `warning` \| `error` \| `default` \| `green` \| `gold` \| `red` \| `blue` \| `violet` |
| extraVariant | no | how `extra` renders top-right: `text` (default, plain), `badge` (glow dot + uppercase mono, for CONVERGED/DRIFT/DEGRADED), or `tag` (soft antd Tag pill — for Up to date / status labels) | `text` \| `badge` \| `tag` |
| footer | no | footer section of the panel containing additional items | array |
| footer[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented, usually a widget | string |
| headerLeft | no | optional text to be displayed under the title, on the left side of the Card | string |
| headerLeftParams | no | the values for the placeholders of the message `headerLeftKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `headerLeftKey`; if the message needs a value that is not here, `headerLeft` is shown. | object |
| headerLeftKey | no | the i18n message key for `headerLeft`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `headerLeft` is shown, so keep writing it. | string |
| icon | no | icon displayed in the panel header | object |
| icon.name | yes | name of the icon to display (font awesome icon name eg: `fa-inbox`) | string |
| icon.color | no | color of the icon | string |
| items | yes | list of resource references to display as main content in the panel | array |
| items[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented, usually a widget | string |
| items[].showFrom | no | An ISO (RFC 3339) time. The child is shown from this instant on and not before, judged by the browser's clock, so it changes with the page open and is right however long the page was cached. Set both showFrom and showUntil for a window. A value that does not parse is ignored (the child stays). | string |
| items[].showUntil | no | An ISO (RFC 3339) time. The child is shown until this instant and not after, judged by the browser's clock, so it changes with the page open and is right however long the page was cached. A value that does not parse is ignored (the child stays). | string |
| legend | no | optional legend key shown top-right of the card header (e.g. the reconciliation-rail actual/drift/target swatches): each item is a small colour swatch + label | array |
| legend[].color | yes | swatch colour (palette name, e.g. cyan / magenta / amber) | string |
| legend[].label | yes | swatch label (e.g. actual / drift / target) | string |
| legend[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| legend[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| live | no | show a pulsing "Live" badge next to the card title (for cards backed by a live/SSE feed) | boolean |
| maxWidth | no | the widest the card grows, in pixels; it fills its container up to that width. Absent: it fills its container | integer |
| size | no | antd Card size | `default` \| `small` |
| tags | no | list of string tags to be displayed in the footer | array |
| title | no | text to be displayed as the panel title | string |
| titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| titleVariant | no | how the panel title is rendered. 'heading' (default) = readable card heading (marketplace tiles, detail headers). 'eyebrow' = small mono uppercase letter-spaced muted caption (flight-deck section/panel labels). | `heading` \| `eyebrow` |
| tooltip | no | optional tooltip text shown on the top right side of the card to provide additional context | string |
| tooltipParams | no | the values for the placeholders of the message `tooltipKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tooltipKey`; if the message needs a value that is not here, `tooltip` is shown. | object |
| tooltipKey | no | the i18n message key for `tooltip`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tooltip` is shown, so keep writing it. | string |
| variant | no | antd Card variant | `outlined` \| `borderless` |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |
| widgetActions | no | the Krateo event actions of the widget (renamed from `actions`, which collides with antd Card.actions) | object |
| widgetActions.rest | no | rest api call actions triggered by the widget | array |
| widgetActions.rest[].id | yes | unique identifier for the action | string |
| widgetActions.rest[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| widgetActions.rest[].target | no | builds the object this action writes to from the row it was fired on, so ONE row action serves a list of mixed kinds (Pause on every row of the Compositions list). Each value is text with `${field}` placeholders of the row (a Table or Listy row action; the fields are the row's own values). Without a `resourceRefId` the target is the whole destination: give it a `verb` and the action's own `payload` (no ref is declared, so there is nothing for snowplow to filter on a placeholder). With one, the ref's verb and payload are used and only its path is replaced by the target. A row on which any placeholder has no plain value gets NO action (it is not drawn), and if one is fired anyway nothing is sent and the person is told: a write never goes to a half-built target. Confirmations (including typeToConfirm), `disabledWhenKey` and `disabledReason` work unchanged, and the write is made with the caller's own permissions. | object |
| widgetActions.rest[].target.verb | no | the write's verb when the action names no `resourceRefId`. With a `resourceRefId` it is ignored: the ref's verb is used. | `POST` \| `PUT` \| `PATCH` \| `DELETE` |
| widgetActions.rest[].target.apiVersion | yes | the object's apiVersion, e.g. `${apiVersion}` (`group/version`, or `v1` for the core group) | string |
| widgetActions.rest[].target.resource | yes | the object's plural resource name, e.g. `${resource}` | string |
| widgetActions.rest[].target.name | yes | the object's name, e.g. `${name}` | string |
| widgetActions.rest[].target.namespace | no | the object's namespace, e.g. `${namespace}`. Leave it out for a cluster-scoped object. | string |
| widgetActions.rest[].target.subresource | no | optional: a SUBRESOURCE of the object, e.g. `status`, so a write that must go to the subresource (approving or revoking an object by a PATCH on its `status`) reaches it. Passed to snowplow's `/call` as the `subresource` query parameter, which bypasses the cache for it. One path segment: lowercase letters, digits and `-`, starting and ending with a letter or digit (no `/`, `?`, `#` or `%`); anything else makes the target unbuildable and nothing is sent. A step-up policy that gates the write must name it `<resource>/<subresource>` (e.g. `grants/status`); one that names only `<resource>` does not cover it. Unset: no subresource, the write goes to the object as it always did. | string |
| widgetActions.rest[].requireConfirmation | no | whether user confirmation is required before triggering the action | boolean |
| widgetActions.rest[].confirmation | no | the words of the confirmation this action opens before it runs, written for the person deciding. It does not add a dialog: it changes the words of the one write confirmation that opens anyway (every POST, PUT, PATCH and DELETE, and a read-only action with requireConfirmation). When set, that dialog shows this title, message, optional alert and OK label, and folds its own technical facts (verb, resource, cluster, namespace and the YAML it will send) under a collapsed "What will be sent" disclosure. Without it, the dialog shows those facts as its body. Like any widgetData field it can be filled from widgetDataTemplate (forPath: actions.rest[0].confirmation). | object |
| widgetActions.rest[].confirmation.title | yes | the dialog title: a question naming what will happen, e.g. "Uninstall my-blueprint?" | string |
| widgetActions.rest[].confirmation.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| widgetActions.rest[].confirmation.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| widgetActions.rest[].confirmation.message | yes | one or two sentences under the title saying what the action does, e.g. "This removes the blueprint my-blueprint from the Platform." | string |
| widgetActions.rest[].confirmation.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| widgetActions.rest[].confirmation.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| widgetActions.rest[].confirmation.alert | no | an antd Alert under the message, for what the person should know before confirming (e.g. the compositions created from a blueprint). Leave it out when there is nothing to say. | object |
| widgetActions.rest[].confirmation.alert.type | yes | the Alert's type: warning (amber), info or error | `warning` \| `info` \| `error` |
| widgetActions.rest[].confirmation.alert.message | yes | the Alert's text, e.g. "1 composition was created from it." | string |
| widgetActions.rest[].confirmation.alert.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| widgetActions.rest[].confirmation.alert.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| widgetActions.rest[].confirmation.alert.items | no | the objects the Alert is about, one line each under its text | array |
| widgetActions.rest[].confirmation.alert.items[].label | yes | the object's name | string |
| widgetActions.rest[].confirmation.alert.items[].href | no | where the label links to; it opens in a new tab, so the confirmation stays open | string |
| widgetActions.rest[].confirmation.alert.items[].tag | no | a short neutral tag after the label, e.g. the object's own state word (Ready, Paused) | string |
| widgetActions.rest[].confirmation.alert.items[].tagParams | no | the values for the placeholders of the message `tagKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tagKey`; if the message needs a value that is not here, `tag` is shown. | object |
| widgetActions.rest[].confirmation.alert.items[].tagKey | no | the i18n message key for `tag`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tag` is shown, so keep writing it. | string |
| widgetActions.rest[].confirmation.changes | no | the form values this confirmation lists as old to new, one line each, so the person sees what a Save changes. Each entry names a field of the submitting Form and the words the person knows it by. The Form fills `from` (what the form opened with) and `to` (what is being saved) when it submits, and the dialog lists only the entries whose value changed. An action no Form submits has no form values, so lists nothing. | array |
| widgetActions.rest[].confirmation.changes[].name | yes | the Form field's name: the key the Form collects the value under | string |
| widgetActions.rest[].confirmation.changes[].label | yes | what the person calls the field, e.g. "Primary colour" | string |
| widgetActions.rest[].confirmation.changes[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| widgetActions.rest[].confirmation.changes[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| widgetActions.rest[].confirmation.changes[].from | no | filled in by the Form, not authored: the value the form opened with; empty when the field had none | string |
| widgetActions.rest[].confirmation.changes[].to | no | filled in by the Form, not authored: the value being saved; empty when the field is now empty | string |
| widgetActions.rest[].confirmation.typeToConfirm | no | asks the person to type a name before the OK button is enabled, so a destructive action cannot be confirmed by habit. The dialog shows an input labelled with the name to type; OK stays disabled until the typed text equals `value` exactly (surrounding spaces are ignored, capitals count). The dialog's own words come from the catalog, not from here. `value` may contain `${field}` placeholders, filled at click time from the row the action was fired on (Table and Listy rowActions) or from the submitting Form's values, so one action serves every row; a field that holds a list is said the way a person would ("a, b and c", "a, b, c and 4 more", "none"), never as JSON; the same `${field}` placeholders work in this confirmation's title, message, alert and OK label, and in the values of its `...Params`. If a placeholder in `value` cannot be filled, the action does not run and the person is told so: the gate is never dropped. | object |
| widgetActions.rest[].confirmation.typeToConfirm.value | yes | the exact text the person must type, e.g. the object's name, or `${name}` to take it from the clicked row | string |
| widgetActions.rest[].confirmation.okLabel | yes | the OK button's label: the verb the action performs, e.g. "Uninstall". The button is danger-styled when the write deletes, as without a confirmation | string |
| widgetActions.rest[].confirmation.okLabelParams | no | the values for the placeholders of the message `okLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okLabelKey`; if the message needs a value that is not here, `okLabel` is shown. | object |
| widgetActions.rest[].confirmation.okLabelKey | no | the i18n message key for `okLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okLabel` is shown, so keep writing it. | string |
| widgetActions.rest[].errorMessage | no | a message that will be displayed inside a toast in case of error | string |
| widgetActions.rest[].errorMessageParams | no | the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown. | object |
| widgetActions.rest[].errorMessageKey | no | the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it. | string |
| widgetActions.rest[].errorMessageCases | no | what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change. | array |
| widgetActions.rest[].errorMessageCases[].status | no | the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status. | string |
| widgetActions.rest[].errorMessageCases[].when | no | a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone. | string |
| widgetActions.rest[].errorMessageCases[].key | yes | the i18n message key of the sentence to show, as `<area>.<widget>.<field>`. | string |
| widgetActions.rest[].errorMessageCases[].params | no | the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives. | object |
| widgetActions.rest[].errorMessageCases[].fallback | no | the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`. | string |
| widgetActions.rest[].fanOutPath | no | name of an ARRAY field in the submitted values: the action fans out into ONE ordered write per element (for each write, that field is replaced by the single element before payload/payloadToOverride interpolation). The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics); onEventNavigateTo is not supported on a fan-out action | string |
| widgetActions.rest[].ops | no | ordered list of DISTINCT writes applied as ONE gated set (e.g. one Form submit creating a Role AND its RoleBinding): each op resolves its OWN resourceRefId (verb + path + payload base) and builds its OWN payload/payloadToOverride against the SAME submitted values. The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics). Mutually exclusive with fanOutPath; onEventNavigateTo is not supported on a multi-op action. The action's own top-level payload/payloadToOverride are IGNORED when ops is present and its top-level resourceRefId is ignored for dispatch (it must still name a valid resource ref — point it at the first op's) | array |
| widgetActions.rest[].ops[].resourceRefId | yes | the identifier of the resource ref this op targets: its verb (must be mutating), path and payload base | string |
| widgetActions.rest[].ops[].fanOutPath | no | name of an ARRAY field in the submitted values: this op expands into ONE write per element, in the array's order (for each write that field is replaced by the single element before payload/payloadToOverride interpolation), e.g. one DELETE per access grant beside the DELETE of the user. An array with nothing in it adds no write. Absent: the op is one write. Not the action's own top-level fanOutPath, which stays exclusive with ops | string |
| widgetActions.rest[].ops[].payload | no | static payload sent with this op's request | object |
| widgetActions.rest[].ops[].payloadToOverride | no | list of this op's payload fields to override dynamically (values interpolate against the same submitted values as every other op) | array |
| widgetActions.rest[].ops[].payloadToOverride[].name | yes | name of the field to override | string |
| widgetActions.rest[].ops[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| widgetActions.rest[].successMessage | no | a message that will be displayed inside a toast in case of success | string |
| widgetActions.rest[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| widgetActions.rest[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| widgetActions.rest[].verify | no | makes the action check that a write really took effect, for a server that answers 2xx while silently ignoring part of the request (a CRD that prunes a field it does not know, say). A `${…}` jq expression evaluated after a 2xx over the same input as `successMessage`: the object the server answered is `.response`, the request body is `.json`. The check passes only when the result is exactly `true`; `false`, any other value, or an expression that fails to evaluate is a failed check. Write a comparison (`==`, `!=`, `and`, `//`), never an expression that returns text: the answer is read as JSON, so the text "true" would also read as true. Wanting a field set: `${ .response.spec.disabled == true }`; wanting it false or removed: `${ (.response.spec.disabled // false) != true }`. When the check fails the person gets a WARNING with `verifyFailedMessage` instead of the success toast, and nothing that follows only a success (navigating away, closing the form) happens; the page is refreshed as after any write. Applies to a single write: it is refused with `ops`, `fanOutPath` or `onEventNavigateTo`. | string |
| widgetActions.rest[].verifyFailedMessage | no | what the warning says when `verify` fails. Unset: a generic text saying the write was accepted but the change did not take effect. Like `successMessage` it may be a `${…}` jq expression. | string |
| widgetActions.rest[].verifyFailedMessageKey | no | the i18n message key for `verifyFailedMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `verifyFailedMessage` is shown, so keep writing it. | string |
| widgetActions.rest[].verifyFailedMessageParams | no | the values for the placeholders of the message `verifyFailedMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `verifyFailedMessageKey`; if the message needs a value that is not here, `verifyFailedMessage` is shown. | object |
| widgetActions.rest[].confirmAgentOnly | no | for a write to the person's OWN preferences (their saved layout, say): a click the person makes writes at once, with no write confirmation, because they just chose it on the page. The same action pressed on their behalf by an agent (Agentiko) keeps the standard write confirmation, with the words of `confirmation`. The write is audited either way, and carries no confirmation id when nobody confirmed it. Leave it unset for anything that is not the person's own setting. | boolean |
| widgetActions.rest[].undo | no | makes the success toast carry an Undo button. Pressed, it sends the SAME request again (same target, verb and payload) with the fields of `restore` put back, so it undoes what the action replaced: give it the values as they were, which a widgetDataTemplate fills from the data (forPath: actions.rest[0].undo.restore). The values are literal text, never `${…}`. The toast stays for ten seconds, or until Undo is pressed. Undo is a write like any other: it is audited and, unless the action sets `confirmAgentOnly`, it asks for the standard write confirmation. | object |
| widgetActions.rest[].undo.label | no | the Undo button's text. Absent, "Undo". | string |
| widgetActions.rest[].undo.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| widgetActions.rest[].undo.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| widgetActions.rest[].undo.restore | yes | the payload fields the undo puts back, each as it was before the action | array |
| widgetActions.rest[].undo.restore[].name | yes | path of the field in the request body | string |
| widgetActions.rest[].undo.restore[].value | yes | the field's value as it was, as literal text | string |
| widgetActions.rest[].onSuccessNavigateTo | no | url to navigate to after successful execution | string |
| widgetActions.rest[].onSuccessSetExtras | no | extras the page's other widgets read, set from the answer once the write succeeded: key -> a `${…}` jq expression over the same input as `successMessage` (the object the server answered is `.response`, the request body is `.json`), or plain text kept as written. They live in this page's memory only: never in the address bar or the history, never stored, and they ride in the body of the sibling widgets' reads, not their URL. A value that is a string, number or boolean is kept as text; anything else is kept as its JSON text. Each value is cut at 512 characters and at most 16 keys are kept, so put a flag or a short message here and a long result in a stored object the sibling reads. A sibling reads them as `.<key>` in its `widgetDataTemplate` (snowplow merges extras into the top level of the template data, and a key the data already has wins over an extra of the same name, so choose names the page's RESTActions do not use); setting one reloads every widget on the page. `slice` and `error` are refused, and so is any name a RESTAction on the page uses as a stage name or `errorKey` (snowplow answers that read with a 400): give the keys a distinctive prefix, such as `probe` Leaving the page clears them all, and a Form's `clearExtrasOnEdit` clears chosen ones when a value is edited. Nothing is set when the write fails (see `onErrorSetExtras`). Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| widgetActions.rest[].onErrorSetExtras | no | the same as `onSuccessSetExtras`, for a write the server refused: key -> a `${…}` jq expression over the error body as `.response` (and the request body as `.json`), or plain text. Lets a sibling widget show why a probe failed. A transport failure with no answer sets nothing. Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| widgetActions.rest[].onEventNavigateTo | no | conditional navigation triggered by a specific event | object |
| widgetActions.rest[].onEventNavigateTo.eventReason | yes | identifier of the awaited event reason | string |
| widgetActions.rest[].onEventNavigateTo.url | yes | url to navigate to when the event is received | string |
| widgetActions.rest[].onEventNavigateTo.timeout | no | the timeout in seconds to wait for the event | integer |
| widgetActions.rest[].onEventNavigateTo.reloadRoutes | no | Re-fetch the route table before navigating. Set it when the action creates its own destination — publishing a new page, for example — so the route exists by the time the navigation happens. | boolean |
| widgetActions.rest[].onEventNavigateTo.loadingMessage | no | message to display while waiting for the event | string |
| widgetActions.rest[].onEventNavigateTo.loadingMessageParams | no | the values for the placeholders of the message `loadingMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `loadingMessageKey`; if the message needs a value that is not here, `loadingMessage` is shown. | object |
| widgetActions.rest[].onEventNavigateTo.loadingMessageKey | no | the i18n message key for `loadingMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `loadingMessage` is shown, so keep writing it. | string |
| widgetActions.rest[].type | yes | type of action to execute | `rest` |
| widgetActions.rest[].headers | yes | array of headers as strings, format 'key: value' | array |
| widgetActions.rest[].payload | no | static payload sent with the request | object |
| widgetActions.rest[].payloadToOverride | no | list of payload fields to override dynamically | array |
| widgetActions.rest[].payloadToOverride[].name | yes | name of the field to override | string |
| widgetActions.rest[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| widgetActions.rest[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| widgetActions.rest[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| widgetActions.copy | no | copy-to-clipboard actions: copy a value the page holds, with a toast that says so. Fire one from a Button (`clickActionId`) or a Table or Listy row action (`rowActions[].actionId`); nothing is sent to the server. | array |
| widgetActions.copy[].id | yes | unique identifier for the action | string |
| widgetActions.copy[].type | yes | type of copy action | `copy` |
| widgetActions.copy[].text | yes | the exact text to put on the clipboard (a manifest, a command, a URL, an id). Fill it from data like any widgetData field (widgetDataTemplate, forPath: actions.copy[0].text). On a row action it may carry `${field}` placeholders, filled from the row the action was fired on; a placeholder with no plain value (missing, or a list) copies nothing and says so, never a half-filled text. | string |
| widgetActions.copy[].successMessage | no | what the toast says once the text is copied. Unset: "Copied to the clipboard." | string |
| widgetActions.copy[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| widgetActions.copy[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| widgetActions.navigate | no | client-side navigation actions | array |
| widgetActions.navigate[].id | yes | unique identifier for the action | string |
| widgetActions.navigate[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| widgetActions.navigate[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| widgetActions.navigate[].path | no | the identifier of the route to navigate to | string |
| widgetActions.navigate[].pathValueKey | no | the key of a field of the row this action is fired from whose WHOLE value is the destination: an external URL (a change request, a ticket) or a route the server built. Used in place of `path`, so a `${field}` placeholder is not read as an expression. Only an http(s) URL (opened in a new tab with `noopener noreferrer`) or an in-app route (starts with a single `/`) is followed; any other value (`javascript:`, `data:`, `//host`), an empty one, or an action fired from no row is refused with one sentence and goes nowhere. Wins over `path` when both are set. | string |
| widgetActions.navigate[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| widgetActions.navigate[].requireConfirmation | no | whether user confirmation is required before navigating | boolean |
| widgetActions.navigate[].type | yes | type of navigation action | `navigate` |
| widgetActions.openDrawer | no | actions to open side drawer components | array |
| widgetActions.openDrawer[].id | yes | unique identifier for the drawer action | string |
| widgetActions.openDrawer[].type | yes | type of drawer action | `openDrawer` |
| widgetActions.openDrawer[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| widgetActions.openDrawer[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| widgetActions.openDrawer[].size | no | drawer size to be displayed | `default` \| `large` |
| widgetActions.openDrawer[].title | no | title shown in the drawer header | string |
| widgetActions.openDrawer[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| widgetActions.openDrawer[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| widgetActions.openDrawer[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| widgetActions.openDrawer[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| widgetActions.openDrawer[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| widgetActions.openModal | no | actions to open modal dialog components | array |
| widgetActions.openModal[].id | yes | unique identifier for the modal action | string |
| widgetActions.openModal[].type | yes | type of modal action | `openModal` |
| widgetActions.openModal[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| widgetActions.openModal[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| widgetActions.openModal[].title | no | title shown in the modal header | string |
| widgetActions.openModal[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| widgetActions.openModal[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| widgetActions.openModal[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| widgetActions.openModal[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| widgetActions.openModal[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| widgetActions.openModal[].customWidth | no | the custom width of the value, which should be used by setting the 'custom' value inside the 'size' property | string |
| widgetActions.openModal[].size | no | sets the Modal size, 'default' is 520px, 'large' is 80% of the screen width, 'fullscreen' is 100% of the screen width, 'custom' should be used with the 'customWidth' property | `default` \| `large` \| `fullscreen` \| `custom` |


[Examples](../src/examples/widgets/Card/Card.example.yaml)

---

### Checkbox

Checkbox is a form-control widget wrapping Ant Design Checkbox.Group (multi-select). It renders inside a Form widget's context and binds its value (array) by `name`.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| name | yes | form field key — antd Form.Item `name` | string |
| label | no | antd Form.Item `label` | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| required | no | add a required validation rule | boolean |
| defaultValue | no | initially-checked values — antd Form.Item `initialValue` | array |
| options | yes | antd Checkbox.Group `options` | array |
| options[].label | no | option label (defaults to value) | string |
| options[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| options[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| options[].value | yes | option value | string |
| options[].disabled | no | antd option `disabled` | boolean |
| disabled | no | antd Checkbox.Group `disabled` | boolean |


[Examples](../src/examples/widgets/Checkbox/Checkbox.example.yaml)

---

### Col

Col is a layout component that arranges its children in a vertical stack, aligning them one above the other with spacing between them

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| allowedResources | yes | the list of resources that are allowed to be children of this widget or referenced by it | array |
| items | yes | the items of the column | array |
| items[].resourceRefId | yes | the identifier of the k8s Custom Resource that should be represented, usually a widget | string |
| items[].showFrom | no | An ISO (RFC 3339) time. The child is shown from this instant on and not before, judged by the browser's clock, so it changes with the page open and is right however long the page was cached. Set both showFrom and showUntil for a window. A value that does not parse is ignored (the child stays). | string |
| items[].showUntil | no | An ISO (RFC 3339) time. The child is shown until this instant and not after, judged by the browser's clock, so it changes with the page open and is right however long the page was cached. A value that does not parse is ignored (the child stays). | string |
| span | no | antd Col span — cells occupied, 0 (hidden) to 24 (full width). Renamed from `size`, which is still accepted. | integer |
| offset | no | antd Col offset | integer |
| order | no | antd Col order | integer |
| flex | no | antd Col flex | string |
| xs | no | antd Col xs span | integer |
| sm | no | antd Col sm span | integer |
| md | no | antd Col md span | integer |
| lg | no | antd Col lg span | integer |
| xl | no | antd Col xl span | integer |
| xxl | no | antd Col xxl span | integer |


[Examples](../src/examples/widgets/Col/Col.example.yaml)

---

### Collapse

Collapse renders a list of collapsible panels, following the Ant Design Collapse API (items, defaultActiveKey, accordion, bordered, ghost, size). The panels come from data, so a page can show one per group it does not know in advance (one per alert, per repo, per day). Each panel's body is a child widget (resourceRefId) or a dataSource rendered through the same list rows Listy draws (itemTemplate, grid), optionally capped to its first N items with a footer link.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| allowedResources | no | the resource plurals this container may hold as children. Typed loosely on purpose — the per-widget enums drifted and enforced nothing; containment is checked by the chart lint (design rule X5) against the real widget registry. | array |
| items | yes | antd Collapse `items`: the panels, in order. | array |
| items[].key | no | antd Collapse item `key`: unique among the panels; what defaultActiveKey names. Absent, the panel's resourceRefId, else its position ("0", "1", ...). | string |
| items[].label | no | antd Collapse item `label`: the panel's title. Absent, the header shows only the count and extra (a panel dropped into a Collapse in the Page Builder starts that way, before it is given a title). | string |
| items[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| items[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| items[].count | no | how many items the panel holds, drawn as a count badge after the title and read as part of the header's accessible name. Absent, no badge. | integer |
| items[].status | no | exception-only tint for the count badge (antd Tag status colours): `error` for a panel that holds something broken, `warning` for one that needs attention. Absent, the badge is neutral, as a healthy panel's should be. A panel with a status is also open by default when defaultActiveKey is absent. | `error` \| `warning` |
| items[].extra | no | antd Collapse item `extra`: muted header meta drawn at the header's end, e.g. "12 alerts, largest first". | string |
| items[].extraParams | no | the values for the placeholders of the message `extraKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `extraKey`; if the message needs a value that is not here, `extra` is shown. | object |
| items[].extraKey | no | the i18n message key for `extra`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `extra` is shown, so keep writing it. | string |
| items[].collapsible | no | antd Collapse item `collapsible`: what toggles the panel (the whole header by default). | `header` \| `icon` \| `disabled` |
| items[].extraRefId | no | a widget drawn at the end of the panel's header, beside the title: a Dropdown of the panel's own actions, say. It is a child like a body, matching an `id` in spec.resourcesRefs, and a click on it does not open or fold the panel. It shows even when the panel is folded; a child the caller may not use draws nothing. | string |
| items[].resourceRefId | no | a STATIC body: the child widget to render in the panel, matching an `id` in spec.resourcesRefs. It is fetched the first time the panel opens. Takes precedence over dataSource. | string |
| items[].dataSource | no | a DATA body: the panel's items, each rendered through widgetData.itemTemplate exactly as a Listy row (or card, chip, statistic) is. | array |
| items[].cap | no | draw only the first `cap` items of dataSource. With cap set, the footer is drawn only when dataSource holds more than cap items; without it, the footer is drawn whenever it is set (a list capped server-side). | integer |
| items[].footer | no | text under the panel's dataSource body, e.g. "See all 37 →" (antd List footer). | string |
| items[].footerParams | no | the values for the placeholders of the message `footerKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `footerKey`; if the message needs a value that is not here, `footer` is shown. | object |
| items[].footerKey | no | the i18n message key for `footer`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `footer` is shown, so keep writing it. | string |
| items[].footerNavigateTo | no | in-app route the footer opens (e.g. the table view filtered to this group); when set the footer renders as a link. | string |
| defaultActiveKey | no | antd Collapse `defaultActiveKey`: the keys of the panels open on first render. Absent, every panel with a `status` starts open and the rest start folded (exception groups open, settled ones folded). | array |
| headerVariant | no | how a panel's header is drawn. default is antd's own header. link draws it as a text link: the title in the link colour, with no fill and no frame, the caret right after the title (not at the far end of the header), turning as the panel opens. The `extra` text and widget stay at the end of the header. For a panel that reads as a disclosure ("Show details"), not a section. | `default` \| `link` |
| accordion | no | antd Collapse `accordion`: at most one panel open at a time. | boolean |
| bordered | no | antd Collapse `bordered`. | boolean |
| ghost | no | antd Collapse `ghost`: borderless, transparent panels. | boolean |
| size | no | antd Collapse `size`. | `small` \| `middle` \| `large` |
| itemTemplate | no | serializable substitute for antd renderItem: maps a data element's fields to row slots ({dot.path}; {a|b} first-non-empty) | object |
| itemTemplate.primaryText | no | {dot.path} to the row's main label. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:{dot.path}}` ("52 minutes ago"), `{age:…}` ("52 minutes"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), around a {dot.path} that resolves to an ISO (RFC3339) time, e.g. "Opened {ago:{openedAt}} · {ordinal} from this alert"; a resolved value may also carry the token itself (`{ago:2026-11-04T10:10:27Z}`). Text without a token is shown as written (a chip and a statistic tile's title always are). | string |
| itemTemplate.secondaryText | no | {dot.path} to the value shown opposite the primary text. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:{dot.path}}` ("52 minutes ago"), `{age:…}` ("52 minutes"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), around a {dot.path} that resolves to an ISO (RFC3339) time, e.g. "Opened {ago:{openedAt}} · {ordinal} from this alert"; a resolved value may also carry the token itself (`{ago:2026-11-04T10:10:27Z}`). Text without a token is shown as written (a statistic tile's value always is: give it `formats`). | string |
| itemTemplate.subPrimaryText | no | {dot.path} to the line beneath the primary text. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:{dot.path}}` ("52 minutes ago"), `{age:…}` ("52 minutes"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), around a {dot.path} that resolves to an ISO (RFC3339) time, e.g. "Opened {ago:{openedAt}} · {ordinal} from this alert"; a resolved value may also carry the token itself (`{ago:2026-11-04T10:10:27Z}`). Text without a token is shown as written (as is a subPrimaryTextMono pill). | string |
| itemTemplate.subSecondaryText | no | {dot.path} to the line beneath the secondary text. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:{dot.path}}` ("52 minutes ago"), `{age:…}` ("52 minutes"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), around a {dot.path} that resolves to an ISO (RFC3339) time, e.g. "Opened {ago:{openedAt}} · {ordinal} from this alert"; a resolved value may also carry the token itself (`{ago:2026-11-04T10:10:27Z}`). Text without a token is shown as written. | string |
| itemTemplate.description | no | longer body line (2-line clamp); only rendered by the card rowVariant (e.g. a catalog tile description). A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:{dot.path}}` ("52 minutes ago"), `{age:…}` ("52 minutes"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), around a {dot.path} that resolves to an ISO (RFC3339) time, e.g. "Opened {ago:{openedAt}} · {ordinal} from this alert"; a resolved value may also carry the token itself (`{ago:2026-11-04T10:10:27Z}`). Text without a token is shown as written. | string |
| itemTemplate.cardInstalled | no | card rowVariant: a line above the card's footer that says which version is installed and, when another is on offer, which: "Installed here 1.3.0 · update 1.4.0". Both are `{dot.path}` templates over the item, so a card gets it from the data it already has. Drawn only when `version` resolves non-empty; the update half only when `latest` resolves non-empty and differs from `version`. The words are the portal's, in the viewer's language. | object |
| itemTemplate.cardInstalled.version | yes | {dot.path} to the installed version (e.g. `{installedVersion}`). Empty: nothing is drawn | string |
| itemTemplate.cardInstalled.latest | no | {dot.path} to the version on offer (e.g. `{version}`). Empty or the same as `version`: no update half | string |
| itemTemplate.cardCta | no | card-footer call-to-action cue (e.g. "Configure") shown footer-left when a card rowVariant is clickable (navigateTo); rendered as mono amber text + a sliding arrow (a navigation hint, not a button) | string |
| itemTemplate.cardCtaParams | no | the values for the placeholders of the message `cardCtaKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `cardCtaKey`; if the message needs a value that is not here, `cardCta` is shown. | object |
| itemTemplate.cardCtaKey | no | the i18n message key for `cardCta`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `cardCta` is shown, so keep writing it. | string |
| itemTemplate.cardCtaKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the card's call-to-action cue (`cardCta`), so a cue that differs per row reads in the viewer's language. Where the item's field is a non-empty string the card shows that message, filled from `cardCtaParamsField`; the `cardCta` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the cue is `cardCta` (or the message `cardCtaKey` names), as before. | string |
| itemTemplate.cardCtaParamsField | no | optional, with `cardCtaKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.subPrimaryPlacement | no | where a default row draws `subPrimaryText`: `below` (under the title, in the row's text block; what an unset field draws) or `inline` (on the title's own line after a middle dot, muted and at body weight: "Name · Met"). Each part keeps its own catalog words (`primaryTextKeyField`, `subPrimaryTextKeyField`), so the two are translated apart and joined. | `below` \| `inline` |
| itemTemplate.trailingText | no | {dot.path} to a short note at the row's end, in a slot of its own after `subSecondaryText` (a version beside the namespace, which share no slot). Mono, muted, on one line. Drawn only when it resolves non-empty. | string |
| itemTemplate.trailingTextKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's trailing note (`trailingText`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `trailingTextParamsField`; the `trailingText` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template. | string |
| itemTemplate.trailingTextParamsField | no | optional, with `trailingTextKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.subSecondaryPlacement | no | where a default row draws `subSecondaryText`: `right` (the end of the row, with the tag; what an unset field draws) or `left` (under `subPrimaryText`, in the row's text block; the tag, the link and the actions stay at the end). | `left` \| `right` |
| itemTemplate.reserveActionSlot | no | when true, a default row with no actions keeps the width its action slot takes on the row with the widest set of actions in the list (measured from the labels the list draws, so it follows the viewer's language), so the right-hand text of every row ends at the same x. Unset or false, a row with no actions uses the full width, as before. | boolean |
| itemTemplate.icon | no | {dot.path} to an icon name, or a literal name, shown at the row leading edge. | string |
| itemTemplate.iconVariant | no | leading-indicator style: avatar (solid disc + glyph, default), tile (soft-tint rounded square + glyph), dot (small status dot + halo), inline (the glyph alone, no tile or disc, in the row's color and on the height of the primary text's first line: a check or a cross before a sentence) | `avatar` \| `tile` \| `dot` \| `inline` |
| itemTemplate.tileVariant | no | statistic rowVariant: the tile's antd Card `variant`. outlined (default) frames each tile; borderless draws none, for a strip that already sits in a Card | `outlined` \| `borderless` |
| itemTemplate.tileTitleVariant | no | statistic rowVariant: how the tile's title is drawn. default is the body-size bold title; eyebrow is a small uppercase mono label above the number | `default` \| `eyebrow` |
| itemTemplate.tileDividers | no | statistic rowVariant: true draws a thin vertical divider between neighbouring tiles of a strip, for a strip that sits in a Card with `tileVariant: borderless`. Unset or false: none | boolean |
| itemTemplate.tileSize | no | statistic rowVariant: compact draws a smaller number and tighter padding than default, for a strip that is a side note of a page and not its lead | `default` \| `compact` |
| itemTemplate.subPrimaryTextLinks | no | statistic rowVariant: links drawn inside the caption (`subPrimaryText`), where it names them. Each entry's `token` is a placeholder written in the caption as `{<token>}` (e.g. "from {alerts}"); the tile writes the link there. `label` and `href` are `{dot.path}` templates resolved against the item; an entry draws only when both resolve non-empty, otherwise its placeholder is dropped. An in-app route goes through the router, an http(s) URL opens in a new tab; any other scheme is shown as text. The whole-tile `navigateTo` is unchanged and a click on the link does not reach it | array |
| itemTemplate.subPrimaryTextLinks[].token | yes | the placeholder name used in the caption as `{<token>}`; letters, digits, `-` and `_`. It must not be a field of the item, or the field's value is written there instead | string |
| itemTemplate.subPrimaryTextLinks[].label | yes | the link's text: a literal or `{dot.path}` template resolved against the item. To translate it, name a catalog message in `labelKey` (with `labelParams` for its placeholders): the viewer's text replaces the label, and the message is a fixed sentence, not a template | string |
| itemTemplate.subPrimaryTextLinks[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| itemTemplate.subPrimaryTextLinks[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| itemTemplate.subPrimaryTextLinks[].href | no | the link's destination: a `{dot.path}` template resolved against the item. Give `href` or `actionId` | string |
| itemTemplate.subPrimaryTextLinks[].actionId | no | instead of going somewhere, run one of this widget's `actions` (the id of an entry of its action map, the same ones `rowActions` name) with the item as payload: the caption word is a button drawn as a link, and a click on it does not reach the tile. An action the widget does not define, or whose resource the caller may not use, draws the words as plain text (an undefined id is reported once in the console). When both `actionId` and `href` are given, the action runs. Give `href` or `actionId` | string |
| itemTemplate.highlight | no | statistic rowVariant: {dot.path} to a boolean the RESTAction computes. true draws the tile's border in its `color` (in the text colour when it has none), anything else leaves the neutral border. The tile never reads its own value to decide. Absent: the border follows `color`. A borderless tile has no border to highlight | string |
| itemTemplate.rowVariant | no | row layout: default (antd List.Item.Meta — avatar + stacked title/description) | tree (tight single-line mono Relations row: status dot + primaryText + muted inline subPrimaryText + right-aligned colored secondaryText) | card (full antd Card tile — icon-tile + name + version badge (subPrimaryText) + category tag (secondaryText) + description + a footer of rowActions as visible buttons — the Marketplace catalog grid) | chip (compact navigable filter pill — primaryText label + optional count, solid/amber when the item's active flag is set — the data-driven Marketplace facet chips; a chip whose data element carries `removable: true` is an applied filter: a trailing remove mark, the accessible name "Remove filter: <primaryText>", and its navigateTo is the URL without that value) | statistic (one tile of a stats strip: an antd Card holding an antd Statistic, primaryText the title, secondaryText the value, subPrimaryText a secondary caption; `color` tints the value and frame ONLY when it resolves, so the healthy majority stays neutral; without `grid` the tiles fill the row and reflow as it narrows) | `default` \| `tree` \| `card` \| `chip` \| `statistic` |
| itemTemplate.secondaryTextAsTag | no | render secondaryText as a soft-tint Tag pill (e.g. a category) instead of plain text | boolean |
| itemTemplate.secondaryTextColor | no | the colour of `secondaryText` when it is a tag (a search hit's type pill), chosen like `color` from the item. Absent: the pill takes the row's `color`, as it always did. Set it to keep the pill neutral while the dot and a state pill carry the colour. | object |
| itemTemplate.secondaryTextColor.value | no | {dot.path} to the value the colour is chosen from. | string |
| itemTemplate.secondaryTextColor.map | no | Maps a resolved value to a colour token, for example `Ready` to green. | object |
| itemTemplate.secondaryTextColor.default | no | Colour used when the resolved value is absent from the map. | string |
| itemTemplate.primaryTextKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's main label (`primaryText`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `primaryTextParamsField`; the `primaryText` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template, as before. | string |
| itemTemplate.primaryTextParamsField | no | optional, with `primaryTextKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.secondaryTextKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's value shown opposite it (`secondaryText`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `secondaryTextParamsField`; the `secondaryText` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template, as before. | string |
| itemTemplate.secondaryTextParamsField | no | optional, with `secondaryTextKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.subPrimaryTextKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's line beneath the label (`subPrimaryText`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `subPrimaryTextParamsField`; the `subPrimaryText` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template, as before. | string |
| itemTemplate.subPrimaryTextParamsField | no | optional, with `subPrimaryTextKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.subSecondaryTextKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's line beneath the value (`subSecondaryText`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `subSecondaryTextParamsField`; the `subSecondaryText` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template, as before. | string |
| itemTemplate.subSecondaryTextParamsField | no | optional, with `subSecondaryTextKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.descriptionKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's card body line (`description`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `descriptionParamsField`; the `description` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template, as before. | string |
| itemTemplate.descriptionParamsField | no | optional, with `descriptionKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.extraTag | no | a second pill beside `secondaryText` when that is a tag (a search hit's state beside its type), and on a card beside its state and kind tags. Drawn only when `text` resolves non-empty, so a row with no state shows one pill, exactly as without it. | object |
| itemTemplate.extraTag.text | no | {dot.path} template for the pill's words, resolved against the item (data, shown as delivered). | string |
| itemTemplate.extraTag.textKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the pill's words, so words the data builds read in the viewer's language. Where the item's field is a non-empty string the pill shows that message, filled from `textParamsField`; `text` is shown where the catalog has no entry for the key, and where the item has no key. Unset, the pill is `text`, as before. | string |
| itemTemplate.extraTag.textParamsField | no | optional, with `textKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.extraTag.color | no | the pill's colour, resolved per item like the row's own `color`. | object |
| itemTemplate.extraTag.color.value | no | {dot.path} to the value the colour is chosen from. | string |
| itemTemplate.extraTag.color.map | no | Maps a resolved value to a colour token, for example `Ready` to green. | object |
| itemTemplate.extraTag.color.default | no | Colour used when the resolved value is absent from the map. | string |
| itemTemplate.linkText | no | the words of a link at the row's right-hand end that goes to a place of its own, apart from the whole-row `navigateTo` ("Open in Marketplace →", a prerequisite's blueprint). `{dot.path}` placeholders resolve against the item. Drawn only when `linkText` and `linkTo` both resolve non-empty. | string |
| itemTemplate.linkTextParams | no | the values for the placeholders of the message `linkTextKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `linkTextKey`; if the message needs a value that is not here, `linkText` is shown. | object |
| itemTemplate.linkTextKey | no | the i18n message key for `linkText`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `linkText` is shown, so keep writing it. | string |
| itemTemplate.linkTo | no | {dot.path} template for where `linkText` goes: an in-app route (starts with a single `/`) opens through the router, an http(s) URL opens in a new tab with `noopener noreferrer`. Any other value (`javascript:`, `data:`, `//host`) is not a link: the words are drawn as plain text. | string |
| itemTemplate.primaryTextStrong | no | named after antd Typography's `strong`: false draws a default row's primary text at regular weight, for a row that is a sentence (a check or a cross before it) and not a title; unset keeps it bold. A card, chip, tree or statistic row keeps its own type. | boolean |
| itemTemplate.subPrimaryTextMono | no | render subPrimaryText as a small mono bordered pill (e.g. an event involvedObject Kind/name ref) instead of plain sub-text | boolean |
| itemTemplate.highlightSlots | no | which text slots `highlightTerm` marks. Absent: `primaryText` only, so a type pill or a status word in another slot is not marked. | array |
| itemTemplate.highlightTerm | no | a term to emphasise in the row's text: each case-insensitive occurrence in the slots `highlightSlots` names (`primaryText` when absent) is drawn marked (a tint behind it, a weight heavier). A `{path}` template resolved against the item like the slots, so it can name a field the data source copied from the page's URL extras (`{q}`), or a literal. Text stays text: the term is compared as plain text (no pattern, no markup), so characters like `.*` or `<` match only themselves, and nothing from the data is read as HTML. A slot holding a time token is not marked. | string |
| itemTemplate.ellipsis | no | one line each for primaryText and subPrimaryText in the default row, the full text in a tooltip (antd Typography ellipsis) | boolean |
| itemTemplate.navigateTo | no | per-item navigation target ({dot.path} template, e.g. {link}); when it resolves non-empty the row becomes clickable and navigates there (SPA route) | string |
| itemTemplate.health | no | Deprecated, not read since 1.8.182: it fed the page header's worst-child pill, which is gone. Kept so charts that still set it validate | string |
| itemTemplate.color | no | Resolves the row's accent colour per item, so colour carries meaning from the data rather than being fixed by the author. | object |
| itemTemplate.color.value | no | {dot.path} to the value the colour is chosen from. | string |
| itemTemplate.color.map | no | Maps a resolved value to a colour token, for example `Ready` to green. | object |
| itemTemplate.color.default | no | Colour used when the resolved value is absent from the map. | string |
| itemTemplate.status | no | an at-a-glance status indicator (a Font Awesome glyph) rendered top-right of the `card` rowVariant. Each field is a {dot.path} resolved per item; the raw-value -> glyph/colour mapping is computed server-side (jq in the RESTAction), so the widget stays strongly typed. E.g. a blueprint's CompositionDefinition Ready condition resolved to {readyIcon}/{readyColor}/{readyReason}. | object |
| itemTemplate.status.icon | no | {dot.path} to the resolved Font Awesome icon name (e.g. {readyIcon}) | string |
| itemTemplate.status.color | no | {dot.path} to the resolved palette colour (e.g. {readyColor}) | string |
| itemTemplate.status.tooltip | no | {dot.path} tooltip text shown on hover (e.g. {readyReason}) | string |
| itemTemplate.status.tooltipKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the tooltip, so a tooltip the data builds ("Installed · v2.2") reads in the viewer's language. A non-empty string there makes the tooltip that message, filled from `tooltipParamsField`; `tooltip` is the text shown where the catalog has no entry for the key and where the item has no key. | string |
| itemTemplate.status.tooltipParamsField | no | optional, with `tooltipKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.bar | no | per-row horizontal Progress bar (the reconciliation-rail row): an antd Progress line whose percent + stroke colour are resolved per item | object |
| itemTemplate.bar.percent | no | {dot.path} to a 0-100 number (e.g. {healthPercent}) | string |
| itemTemplate.bar.color | no | Resolves the bar's stroke colour per item. | object |
| itemTemplate.bar.color.value | no | {dot.path} to the value the stroke colour is chosen from. | string |
| itemTemplate.bar.color.map | no | Maps a resolved value to a stroke colour token. | object |
| itemTemplate.bar.color.default | no | Stroke colour used when the resolved value is absent from the map. | string |
| itemTemplate.bar.label | no | optional trailing {dot.path} label (e.g. the % text or 7/7) | string |
| itemTemplate.bar.labelKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the bar's label, so a count the data builds ("5 · 3 need attention") reads in the viewer's language. Where the item's field is a non-empty string the bar shows that message, filled from `labelParamsField`; `label` is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the label is its template, as before. | string |
| itemTemplate.bar.labelParamsField | no | optional, with `labelKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.bar.tooltip | no | {dot.path} tooltip text shown when the bar's label is hovered or focused (e.g. {rail.reason}). Resolving to empty leaves the label without a tooltip. | string |
| itemTemplate.bar.variant | no | Bar style: `line` for a standalone progress line, `rail` for the denser reconciliation-rail treatment. | `line` \| `rail` |
| itemTemplate.formats | no | Per-field rendering applied after each {dot.path} resolves. | object |
| itemTemplate.formats.primaryText | no | How the resolved value is rendered: `text` verbatim; or, when it is an ISO (RFC3339) time, in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old ("7 weeks"), `ago` how long ago, in a sentence ("52 minutes ago"), `moment` a point in time ("4 Nov, 11:10"; "10 Sep 2025, 09:30" in another year), `date` the day alone ("4 Nov"). `relative` is the older name for `age` and `datetime` for `moment`. Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. | `text` \| `age` \| `ago` \| `moment` \| `date` \| `datetime` \| `relative` |
| itemTemplate.formats.secondaryText | no | How the resolved value is rendered: `text` verbatim; or, when it is an ISO (RFC3339) time, in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old ("7 weeks"), `ago` how long ago, in a sentence ("52 minutes ago"), `moment` a point in time ("4 Nov, 11:10"; "10 Sep 2025, 09:30" in another year), `date` the day alone ("4 Nov"). `relative` is the older name for `age` and `datetime` for `moment`. Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. | `text` \| `age` \| `ago` \| `moment` \| `date` \| `datetime` \| `relative` |
| itemTemplate.formats.subPrimaryText | no | How the resolved value is rendered: `text` verbatim; or, when it is an ISO (RFC3339) time, in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old ("7 weeks"), `ago` how long ago, in a sentence ("52 minutes ago"), `moment` a point in time ("4 Nov, 11:10"; "10 Sep 2025, 09:30" in another year), `date` the day alone ("4 Nov"). `relative` is the older name for `age` and `datetime` for `moment`. Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. | `text` \| `age` \| `ago` \| `moment` \| `date` \| `datetime` \| `relative` |
| itemTemplate.formats.subSecondaryText | no | How the resolved value is rendered: `text` verbatim; or, when it is an ISO (RFC3339) time, in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old ("7 weeks"), `ago` how long ago, in a sentence ("52 minutes ago"), `moment` a point in time ("4 Nov, 11:10"; "10 Sep 2025, 09:30" in another year), `date` the day alone ("4 Nov"). `relative` is the older name for `age` and `datetime` for `moment`. Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. | `text` \| `age` \| `ago` \| `moment` \| `date` \| `datetime` \| `relative` |
| itemTemplate.rowActions | no | per-row action controls rendered on each row as a kebab (⋯) menu or as buttons (see rowActionsDisplay); each entry references an action id from widgetData.actions and is fired with the row's data as the action payload (customPayload). Distinct from navigateTo (whole-row click). | array |
| itemTemplate.rowActions[].actionId | yes | id of an action defined in widgetData.actions to fire when this menu item is clicked | string |
| itemTemplate.rowActions[].label | yes | menu item label. On a card row (rowVariant: card) it may carry {path} placeholders resolved against the row's data like the itemTemplate's own slots (e.g. '{actionLabel}'), so rows can name different verbs; a card action whose label resolves empty is not rendered on that row. A label without placeholders is shown as written, and so is every label outside the card rowVariant. | string |
| itemTemplate.rowActions[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| itemTemplate.rowActions[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| itemTemplate.rowActions[].icon | no | optional Font Awesome icon name for the menu item; on a card row, {path} placeholders resolve against the row's data like the label's | string |
| itemTemplate.rowActions[].danger | no | render the menu item in a destructive (red) style | boolean |
| itemTemplate.rowActions[].type | no | the button's emphasis where row actions show as buttons (a List card footer, or rowActionsDisplay: buttons). Unset: the first action is primary and the rest default. Set default on the first to have no primary. Ignored in the kebab menu. | `primary` \| `default` |
| itemTemplate.rowActions[].visibleWhenKey | no | optional: the valueKey of a field of the row's data that decides, row by row, whether this action is shown. The action is drawn on a row whose field at this key is the string "true"; on every other row it is absent (not disabled): a field that is missing or holds any other value (a boolean included) hides it, so a RESTAction that forgets the cell never offers an action it did not mean to. A row with no visible action has an empty action slot (no kebab, no buttons). The field needs no slot in the template. Unset, the action is shown on every row, exactly as without it. | string |
| itemTemplate.rowActions[].disabledWhenKey | no | optional: the key of a field of the row that decides, row by row, whether this action is drawn disabled: on a row where that field is the string "true" the control stays visible but cannot be used, and shows `disabledReason` (on hover and focus for buttons, under the label in the menu). Any other value, or a missing field, leaves it enabled, and the server still decides. Build the field from an access review so a person who may not act sees why. Unset, the action is never disabled. | string |
| itemTemplate.rowActions[].disabledReason | no | why the action is disabled on a row where `disabledWhenKey` is "true", one plain sentence ("You need edit access to scale this"). Read as the control's description. Without it the control is disabled with no reason, so always set it. | string |
| itemTemplate.rowActions[].disabledReasonKey | no | the i18n message key for `disabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `disabledReason` is shown, so keep writing it. | string |
| itemTemplate.rowActions[].disabledReasonParams | no | the values for the placeholders of the message `disabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `disabledReasonKey`; if the message needs a value that is not here, `disabledReason` is shown. | object |
| itemTemplate.rowActions[].disabledReasonKeyField | no | optional: the name of a field of the row that holds a catalog message KEY for that row's reason (e.g. `notReadyReasonKey`), so each row says its own why in the viewer's language. On a row where the field is a non-empty string the action is drawn disabled and shows that message, filled with the values of `disabledReasonParamsField`, in place of `disabledReason`; `disabledReason` is still the text shown where the catalog has no entry for the key. An empty or missing field leaves the action enabled (or disabled by `disabledWhenKey`, with `disabledReason`). Unset, every row uses `disabledReason`. | string |
| itemTemplate.rowActions[].disabledReasonParamsField | no | optional, with `disabledReasonKeyField`: the name of a field of the row holding the ICU values of that message, as an object or as the JSON text of one (a Table cell's `stringValue`), e.g. `{"crd": "redis"}`. Unset, the message is filled with no values. | string |
| itemTemplate.rowActions[].inline | no | optional: draw this action as a visible text link beside the row's kebab instead of inside it, so the one verb people come to the row for ("Manage access") is one click away and the rest stay in the menu. Read only in the default `menu` display (the `buttons` display already shows every verb); when every action of the row is inline the kebab is not drawn. A disabled inline action shows its `disabledReason` like a button does. Unset, the action is a menu item, as before. | boolean |
| itemTemplate.rowActions[].intent | no | optional: `agentiko` draws this action as the entry point to the Agentiko agent, exactly as the Agentiko Button widget does: the gradient fill and mark (outlined with `type: default`); with the agent not licensed, outlined with a lock and a reason a keyboard reaches, still live (its action opens the rail on the licence panel); with the agent unreachable, disabled with that reason. Point `actionId` at a navigate action whose path is the `?ask=` prompt. In the kebab the item keeps the mark or the lock beside its label and its reason under it. Unset, an ordinary action. | `agentiko` |
| itemTemplate.rowActionsDisplay | no | how the default rowVariant presents rowActions: menu (a kebab (⋯) at the row's end, default) | buttons (antd Buttons at the row's end, in declared order: the first primary, the rest default, a danger entry as danger). The whole-row click (navigateTo) is unchanged either way. The card rowVariant renders buttons, unless a chart writes menu: then the card draws the kebab (the same items, visibility and disabled reasons) at the end of its footer, after the cue. | `menu` \| `buttons` |
| grid | no | antd List grid layout (ListGridType); presence enables grid mode | object |
| grid.gutter | no | Spacing between grid columns, in pixels. Mirrors antd List `grid.gutter`. | integer |
| grid.column | no | Number of columns at the default breakpoint. Mirrors antd List `grid.column`. | integer |
| grid.xs | no | Number of columns at the extra-small breakpoint. Mirrors antd List `grid.xs`. | integer |
| grid.sm | no | Number of columns at the small breakpoint. Mirrors antd List `grid.sm`. | integer |
| grid.md | no | Number of columns at the medium breakpoint. Mirrors antd List `grid.md`. | integer |
| grid.lg | no | Number of columns at the large breakpoint. Mirrors antd List `grid.lg`. | integer |
| grid.xl | no | Number of columns at the extra-large breakpoint. Mirrors antd List `grid.xl`. | integer |
| grid.xxl | no | Number of columns at the extra-extra-large breakpoint. Mirrors antd List `grid.xxl`. | integer |
| actions | no | the actions of the widget (canonical map; see src/schemas/actions.schema.json). Referenced per-row by itemTemplate.rowActions in the panels' dataSource bodies. | object |
| actions.rest | no | rest api call actions triggered by the widget | array |
| actions.rest[].id | yes | unique identifier for the action | string |
| actions.rest[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| actions.rest[].target | no | builds the object this action writes to from the row it was fired on, so ONE row action serves a list of mixed kinds (Pause on every row of the Compositions list). Each value is text with `${field}` placeholders of the row (a Table or Listy row action; the fields are the row's own values). Without a `resourceRefId` the target is the whole destination: give it a `verb` and the action's own `payload` (no ref is declared, so there is nothing for snowplow to filter on a placeholder). With one, the ref's verb and payload are used and only its path is replaced by the target. A row on which any placeholder has no plain value gets NO action (it is not drawn), and if one is fired anyway nothing is sent and the person is told: a write never goes to a half-built target. Confirmations (including typeToConfirm), `disabledWhenKey` and `disabledReason` work unchanged, and the write is made with the caller's own permissions. | object |
| actions.rest[].target.verb | no | the write's verb when the action names no `resourceRefId`. With a `resourceRefId` it is ignored: the ref's verb is used. | `POST` \| `PUT` \| `PATCH` \| `DELETE` |
| actions.rest[].target.apiVersion | yes | the object's apiVersion, e.g. `${apiVersion}` (`group/version`, or `v1` for the core group) | string |
| actions.rest[].target.resource | yes | the object's plural resource name, e.g. `${resource}` | string |
| actions.rest[].target.name | yes | the object's name, e.g. `${name}` | string |
| actions.rest[].target.namespace | no | the object's namespace, e.g. `${namespace}`. Leave it out for a cluster-scoped object. | string |
| actions.rest[].target.subresource | no | optional: a SUBRESOURCE of the object, e.g. `status`, so a write that must go to the subresource (approving or revoking an object by a PATCH on its `status`) reaches it. Passed to snowplow's `/call` as the `subresource` query parameter, which bypasses the cache for it. One path segment: lowercase letters, digits and `-`, starting and ending with a letter or digit (no `/`, `?`, `#` or `%`); anything else makes the target unbuildable and nothing is sent. A step-up policy that gates the write must name it `<resource>/<subresource>` (e.g. `grants/status`); one that names only `<resource>` does not cover it. Unset: no subresource, the write goes to the object as it always did. | string |
| actions.rest[].requireConfirmation | no | whether user confirmation is required before triggering the action | boolean |
| actions.rest[].confirmation | no | the words of the confirmation this action opens before it runs, written for the person deciding. It does not add a dialog: it changes the words of the one write confirmation that opens anyway (every POST, PUT, PATCH and DELETE, and a read-only action with requireConfirmation). When set, that dialog shows this title, message, optional alert and OK label, and folds its own technical facts (verb, resource, cluster, namespace and the YAML it will send) under a collapsed "What will be sent" disclosure. Without it, the dialog shows those facts as its body. Like any widgetData field it can be filled from widgetDataTemplate (forPath: actions.rest[0].confirmation). | object |
| actions.rest[].confirmation.title | yes | the dialog title: a question naming what will happen, e.g. "Uninstall my-blueprint?" | string |
| actions.rest[].confirmation.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.rest[].confirmation.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.rest[].confirmation.message | yes | one or two sentences under the title saying what the action does, e.g. "This removes the blueprint my-blueprint from the Platform." | string |
| actions.rest[].confirmation.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| actions.rest[].confirmation.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| actions.rest[].confirmation.alert | no | an antd Alert under the message, for what the person should know before confirming (e.g. the compositions created from a blueprint). Leave it out when there is nothing to say. | object |
| actions.rest[].confirmation.alert.type | yes | the Alert's type: warning (amber), info or error | `warning` \| `info` \| `error` |
| actions.rest[].confirmation.alert.message | yes | the Alert's text, e.g. "1 composition was created from it." | string |
| actions.rest[].confirmation.alert.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| actions.rest[].confirmation.alert.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| actions.rest[].confirmation.alert.items | no | the objects the Alert is about, one line each under its text | array |
| actions.rest[].confirmation.alert.items[].label | yes | the object's name | string |
| actions.rest[].confirmation.alert.items[].href | no | where the label links to; it opens in a new tab, so the confirmation stays open | string |
| actions.rest[].confirmation.alert.items[].tag | no | a short neutral tag after the label, e.g. the object's own state word (Ready, Paused) | string |
| actions.rest[].confirmation.alert.items[].tagParams | no | the values for the placeholders of the message `tagKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tagKey`; if the message needs a value that is not here, `tag` is shown. | object |
| actions.rest[].confirmation.alert.items[].tagKey | no | the i18n message key for `tag`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tag` is shown, so keep writing it. | string |
| actions.rest[].confirmation.changes | no | the form values this confirmation lists as old to new, one line each, so the person sees what a Save changes. Each entry names a field of the submitting Form and the words the person knows it by. The Form fills `from` (what the form opened with) and `to` (what is being saved) when it submits, and the dialog lists only the entries whose value changed. An action no Form submits has no form values, so lists nothing. | array |
| actions.rest[].confirmation.changes[].name | yes | the Form field's name: the key the Form collects the value under | string |
| actions.rest[].confirmation.changes[].label | yes | what the person calls the field, e.g. "Primary colour" | string |
| actions.rest[].confirmation.changes[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| actions.rest[].confirmation.changes[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| actions.rest[].confirmation.changes[].from | no | filled in by the Form, not authored: the value the form opened with; empty when the field had none | string |
| actions.rest[].confirmation.changes[].to | no | filled in by the Form, not authored: the value being saved; empty when the field is now empty | string |
| actions.rest[].confirmation.typeToConfirm | no | asks the person to type a name before the OK button is enabled, so a destructive action cannot be confirmed by habit. The dialog shows an input labelled with the name to type; OK stays disabled until the typed text equals `value` exactly (surrounding spaces are ignored, capitals count). The dialog's own words come from the catalog, not from here. `value` may contain `${field}` placeholders, filled at click time from the row the action was fired on (Table and Listy rowActions) or from the submitting Form's values, so one action serves every row; a field that holds a list is said the way a person would ("a, b and c", "a, b, c and 4 more", "none"), never as JSON; the same `${field}` placeholders work in this confirmation's title, message, alert and OK label, and in the values of its `...Params`. If a placeholder in `value` cannot be filled, the action does not run and the person is told so: the gate is never dropped. | object |
| actions.rest[].confirmation.typeToConfirm.value | yes | the exact text the person must type, e.g. the object's name, or `${name}` to take it from the clicked row | string |
| actions.rest[].confirmation.okLabel | yes | the OK button's label: the verb the action performs, e.g. "Uninstall". The button is danger-styled when the write deletes, as without a confirmation | string |
| actions.rest[].confirmation.okLabelParams | no | the values for the placeholders of the message `okLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okLabelKey`; if the message needs a value that is not here, `okLabel` is shown. | object |
| actions.rest[].confirmation.okLabelKey | no | the i18n message key for `okLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okLabel` is shown, so keep writing it. | string |
| actions.rest[].errorMessage | no | a message that will be displayed inside a toast in case of error | string |
| actions.rest[].errorMessageParams | no | the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown. | object |
| actions.rest[].errorMessageKey | no | the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it. | string |
| actions.rest[].errorMessageCases | no | what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change. | array |
| actions.rest[].errorMessageCases[].status | no | the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status. | string |
| actions.rest[].errorMessageCases[].when | no | a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone. | string |
| actions.rest[].errorMessageCases[].key | yes | the i18n message key of the sentence to show, as `<area>.<widget>.<field>`. | string |
| actions.rest[].errorMessageCases[].params | no | the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives. | object |
| actions.rest[].errorMessageCases[].fallback | no | the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`. | string |
| actions.rest[].fanOutPath | no | name of an ARRAY field in the submitted values: the action fans out into ONE ordered write per element (for each write, that field is replaced by the single element before payload/payloadToOverride interpolation). The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics); onEventNavigateTo is not supported on a fan-out action | string |
| actions.rest[].ops | no | ordered list of DISTINCT writes applied as ONE gated set (e.g. one Form submit creating a Role AND its RoleBinding): each op resolves its OWN resourceRefId (verb + path + payload base) and builds its OWN payload/payloadToOverride against the SAME submitted values. The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics). Mutually exclusive with fanOutPath; onEventNavigateTo is not supported on a multi-op action. The action's own top-level payload/payloadToOverride are IGNORED when ops is present and its top-level resourceRefId is ignored for dispatch (it must still name a valid resource ref — point it at the first op's) | array |
| actions.rest[].ops[].resourceRefId | yes | the identifier of the resource ref this op targets: its verb (must be mutating), path and payload base | string |
| actions.rest[].ops[].fanOutPath | no | name of an ARRAY field in the submitted values: this op expands into ONE write per element, in the array's order (for each write that field is replaced by the single element before payload/payloadToOverride interpolation), e.g. one DELETE per access grant beside the DELETE of the user. An array with nothing in it adds no write. Absent: the op is one write. Not the action's own top-level fanOutPath, which stays exclusive with ops | string |
| actions.rest[].ops[].payload | no | static payload sent with this op's request | object |
| actions.rest[].ops[].payloadToOverride | no | list of this op's payload fields to override dynamically (values interpolate against the same submitted values as every other op) | array |
| actions.rest[].ops[].payloadToOverride[].name | yes | name of the field to override | string |
| actions.rest[].ops[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| actions.rest[].successMessage | no | a message that will be displayed inside a toast in case of success | string |
| actions.rest[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| actions.rest[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| actions.rest[].verify | no | makes the action check that a write really took effect, for a server that answers 2xx while silently ignoring part of the request (a CRD that prunes a field it does not know, say). A `${…}` jq expression evaluated after a 2xx over the same input as `successMessage`: the object the server answered is `.response`, the request body is `.json`. The check passes only when the result is exactly `true`; `false`, any other value, or an expression that fails to evaluate is a failed check. Write a comparison (`==`, `!=`, `and`, `//`), never an expression that returns text: the answer is read as JSON, so the text "true" would also read as true. Wanting a field set: `${ .response.spec.disabled == true }`; wanting it false or removed: `${ (.response.spec.disabled // false) != true }`. When the check fails the person gets a WARNING with `verifyFailedMessage` instead of the success toast, and nothing that follows only a success (navigating away, closing the form) happens; the page is refreshed as after any write. Applies to a single write: it is refused with `ops`, `fanOutPath` or `onEventNavigateTo`. | string |
| actions.rest[].verifyFailedMessage | no | what the warning says when `verify` fails. Unset: a generic text saying the write was accepted but the change did not take effect. Like `successMessage` it may be a `${…}` jq expression. | string |
| actions.rest[].verifyFailedMessageKey | no | the i18n message key for `verifyFailedMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `verifyFailedMessage` is shown, so keep writing it. | string |
| actions.rest[].verifyFailedMessageParams | no | the values for the placeholders of the message `verifyFailedMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `verifyFailedMessageKey`; if the message needs a value that is not here, `verifyFailedMessage` is shown. | object |
| actions.rest[].confirmAgentOnly | no | for a write to the person's OWN preferences (their saved layout, say): a click the person makes writes at once, with no write confirmation, because they just chose it on the page. The same action pressed on their behalf by an agent (Agentiko) keeps the standard write confirmation, with the words of `confirmation`. The write is audited either way, and carries no confirmation id when nobody confirmed it. Leave it unset for anything that is not the person's own setting. | boolean |
| actions.rest[].undo | no | makes the success toast carry an Undo button. Pressed, it sends the SAME request again (same target, verb and payload) with the fields of `restore` put back, so it undoes what the action replaced: give it the values as they were, which a widgetDataTemplate fills from the data (forPath: actions.rest[0].undo.restore). The values are literal text, never `${…}`. The toast stays for ten seconds, or until Undo is pressed. Undo is a write like any other: it is audited and, unless the action sets `confirmAgentOnly`, it asks for the standard write confirmation. | object |
| actions.rest[].undo.label | no | the Undo button's text. Absent, "Undo". | string |
| actions.rest[].undo.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| actions.rest[].undo.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| actions.rest[].undo.restore | yes | the payload fields the undo puts back, each as it was before the action | array |
| actions.rest[].undo.restore[].name | yes | path of the field in the request body | string |
| actions.rest[].undo.restore[].value | yes | the field's value as it was, as literal text | string |
| actions.rest[].onSuccessNavigateTo | no | url to navigate to after successful execution | string |
| actions.rest[].onSuccessSetExtras | no | extras the page's other widgets read, set from the answer once the write succeeded: key -> a `${…}` jq expression over the same input as `successMessage` (the object the server answered is `.response`, the request body is `.json`), or plain text kept as written. They live in this page's memory only: never in the address bar or the history, never stored, and they ride in the body of the sibling widgets' reads, not their URL. A value that is a string, number or boolean is kept as text; anything else is kept as its JSON text. Each value is cut at 512 characters and at most 16 keys are kept, so put a flag or a short message here and a long result in a stored object the sibling reads. A sibling reads them as `.<key>` in its `widgetDataTemplate` (snowplow merges extras into the top level of the template data, and a key the data already has wins over an extra of the same name, so choose names the page's RESTActions do not use); setting one reloads every widget on the page. `slice` and `error` are refused, and so is any name a RESTAction on the page uses as a stage name or `errorKey` (snowplow answers that read with a 400): give the keys a distinctive prefix, such as `probe` Leaving the page clears them all, and a Form's `clearExtrasOnEdit` clears chosen ones when a value is edited. Nothing is set when the write fails (see `onErrorSetExtras`). Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| actions.rest[].onErrorSetExtras | no | the same as `onSuccessSetExtras`, for a write the server refused: key -> a `${…}` jq expression over the error body as `.response` (and the request body as `.json`), or plain text. Lets a sibling widget show why a probe failed. A transport failure with no answer sets nothing. Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| actions.rest[].onEventNavigateTo | no | conditional navigation triggered by a specific event | object |
| actions.rest[].onEventNavigateTo.eventReason | yes | identifier of the awaited event reason | string |
| actions.rest[].onEventNavigateTo.url | yes | url to navigate to when the event is received | string |
| actions.rest[].onEventNavigateTo.timeout | no | the timeout in seconds to wait for the event | integer |
| actions.rest[].onEventNavigateTo.reloadRoutes | no | Re-fetch the route table before navigating. Set it when the action creates its own destination — publishing a new page, for example — so the route exists by the time the navigation happens. | boolean |
| actions.rest[].onEventNavigateTo.loadingMessage | no | message to display while waiting for the event | string |
| actions.rest[].onEventNavigateTo.loadingMessageParams | no | the values for the placeholders of the message `loadingMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `loadingMessageKey`; if the message needs a value that is not here, `loadingMessage` is shown. | object |
| actions.rest[].onEventNavigateTo.loadingMessageKey | no | the i18n message key for `loadingMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `loadingMessage` is shown, so keep writing it. | string |
| actions.rest[].type | yes | type of action to execute | `rest` |
| actions.rest[].headers | yes | array of headers as strings, format 'key: value' | array |
| actions.rest[].payload | no | static payload sent with the request | object |
| actions.rest[].payloadToOverride | no | list of payload fields to override dynamically | array |
| actions.rest[].payloadToOverride[].name | yes | name of the field to override | string |
| actions.rest[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| actions.rest[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.rest[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.copy | no | copy-to-clipboard actions: copy a value the page holds, with a toast that says so. Fire one from a Button (`clickActionId`) or a Table or Listy row action (`rowActions[].actionId`); nothing is sent to the server. | array |
| actions.copy[].id | yes | unique identifier for the action | string |
| actions.copy[].type | yes | type of copy action | `copy` |
| actions.copy[].text | yes | the exact text to put on the clipboard (a manifest, a command, a URL, an id). Fill it from data like any widgetData field (widgetDataTemplate, forPath: actions.copy[0].text). On a row action it may carry `${field}` placeholders, filled from the row the action was fired on; a placeholder with no plain value (missing, or a list) copies nothing and says so, never a half-filled text. | string |
| actions.copy[].successMessage | no | what the toast says once the text is copied. Unset: "Copied to the clipboard." | string |
| actions.copy[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| actions.copy[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| actions.navigate | no | client-side navigation actions | array |
| actions.navigate[].id | yes | unique identifier for the action | string |
| actions.navigate[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.navigate[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.navigate[].path | no | the identifier of the route to navigate to | string |
| actions.navigate[].pathValueKey | no | the key of a field of the row this action is fired from whose WHOLE value is the destination: an external URL (a change request, a ticket) or a route the server built. Used in place of `path`, so a `${field}` placeholder is not read as an expression. Only an http(s) URL (opened in a new tab with `noopener noreferrer`) or an in-app route (starts with a single `/`) is followed; any other value (`javascript:`, `data:`, `//host`), an empty one, or an action fired from no row is refused with one sentence and goes nowhere. Wins over `path` when both are set. | string |
| actions.navigate[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| actions.navigate[].requireConfirmation | no | whether user confirmation is required before navigating | boolean |
| actions.navigate[].type | yes | type of navigation action | `navigate` |
| actions.openDrawer | no | actions to open side drawer components | array |
| actions.openDrawer[].id | yes | unique identifier for the drawer action | string |
| actions.openDrawer[].type | yes | type of drawer action | `openDrawer` |
| actions.openDrawer[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| actions.openDrawer[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| actions.openDrawer[].size | no | drawer size to be displayed | `default` \| `large` |
| actions.openDrawer[].title | no | title shown in the drawer header | string |
| actions.openDrawer[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.openDrawer[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.openDrawer[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| actions.openDrawer[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.openDrawer[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.openModal | no | actions to open modal dialog components | array |
| actions.openModal[].id | yes | unique identifier for the modal action | string |
| actions.openModal[].type | yes | type of modal action | `openModal` |
| actions.openModal[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| actions.openModal[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| actions.openModal[].title | no | title shown in the modal header | string |
| actions.openModal[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.openModal[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.openModal[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| actions.openModal[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.openModal[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.openModal[].customWidth | no | the custom width of the value, which should be used by setting the 'custom' value inside the 'size' property | string |
| actions.openModal[].size | no | sets the Modal size, 'default' is 520px, 'large' is 80% of the screen width, 'fullscreen' is 100% of the screen width, 'custom' should be used with the 'customWidth' property | `default` \| `large` \| `fullscreen` \| `custom` |


[Examples](../src/examples/widgets/Collapse/Collapse.example.yaml)

---

### ColorPicker

ColorPicker is a form-control widget wrapping Ant Design ColorPicker. It renders inside a Form widget's context and binds its value by `name`, as a hex string (empty when no colour is set).

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| name | yes | form field key — antd Form.Item `name` | string |
| label | no | antd Form.Item `label` | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| required | no | add a required validation rule | boolean |
| defaultValue | no | antd Form.Item `initialValue`: a hex colour such as #1668dc | string |
| allowClear | no | antd ColorPicker `allowClear`: lets the person remove the colour; the field then holds an empty string | boolean |
| placeholder | no | the text written beside the swatch while no colour is set, for example "Default" when an empty field means the default. antd writes "Transparent" for no value, which is wrong for a field that is empty rather than clear; with no placeholder an empty field writes nothing. Not used once a colour is set. | string |
| placeholderParams | no | the values for the placeholders of the message `placeholderKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `placeholderKey`; if the message needs a value that is not here, `placeholder` is shown. | object |
| placeholderKey | no | the i18n message key for `placeholder`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `placeholder` is shown, so keep writing it. | string |
| showText | no | antd ColorPicker `showText`: write the hex value beside the swatch (default true) | boolean |
| size | no | antd ColorPicker `size` | `small` \| `middle` \| `large` |
| disabled | no | antd ColorPicker `disabled` | boolean |


[Examples](../src/examples/widgets/ColorPicker/ColorPicker.example.yaml)

---

### DatePicker

DatePicker is a form-control widget wrapping Ant Design DatePicker. It renders inside a Form widget's context and binds its value by `name`. Values are ISO date strings (converted to/from Day.js).

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| name | yes | form field key — antd Form.Item `name` | string |
| label | no | antd Form.Item `label` | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| required | no | add a required validation rule | boolean |
| defaultValue | no | initial date as an ISO string (parsed via Day.js into Form.Item `initialValue`) | string |
| placeholder | no | antd DatePicker `placeholder` | string |
| placeholderParams | no | the values for the placeholders of the message `placeholderKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `placeholderKey`; if the message needs a value that is not here, `placeholder` is shown. | object |
| placeholderKey | no | the i18n message key for `placeholder`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `placeholder` is shown, so keep writing it. | string |
| picker | no | antd DatePicker `picker` | `date` \| `week` \| `month` \| `quarter` \| `year` |
| format | no | antd DatePicker `format` (display format) | string |
| size | no | antd DatePicker `size` | `small` \| `middle` \| `large` |
| disabled | no | antd DatePicker `disabled` | boolean |


[Examples](../src/examples/widgets/DatePicker/DatePicker.example.yaml)

---

### Descriptions

Descriptions displays multiple read-only label/value pairs in a definition list (antd Descriptions)

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| bordered | no | whether to render cell borders (antd Descriptions `bordered`) | boolean |
| labelLayout | no | `variant: form` only: where a field's label sits. above (default): over its value, on the connector rail. inline: on the value's own row, the labels one aligned column (as wide as the widest) and the values the next, quiet (muted label at body weight, no rail, no shaded cell). Used with one column (`column` 1 or absent); with more, the label stays above. It is also above where the container is too narrow for it: inline holds while the label column (the widest label's own width, at most 40% of the container) plus a value of at least 160px fit, so a 376px column goes inline for short labels. | `above` \| `inline` |
| labelColumn | no | true draws the labels as a column of their own and the values as another, every label starting at the same place and every value starting beside the widest label (antd Descriptions' own cell layout, `bordered`, without its frame): a two-column label/value list. Unset or false: each label sits directly before its own value, as it always did. With `column` above 1 the label/value pairs repeat across the row, each pair in its own two columns. Ignored with `variant: form` (which stacks the label over the value) and when `bordered` is set (the frame already aligns them). | boolean |
| column | no | the most label/value pairs per row (antd Descriptions `column`). The widget uses fewer when its own container is narrow (a phone, a card, a drawer), down to one, so a value is never squeezed into a column of a few letters; in a wide container it has exactly `column`. With `variant: form`, one column keeps the connector rail; two or more make each section a grid of fields, label above value, without the rail. | integer |
| items | yes | the label/value pairs to display | array |
| items[].foldAfter | no | with `lines`: how many lines show before the rest folds behind a text link, "and N more", that opens them in place and then reads "Show fewer". Absent: every line shows. A list of exactly this many lines does not fold. | integer |
| items[].format | no | when `value` is an ISO (RFC3339) time, how it is written, in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old ("7 weeks"), `ago` how long ago, in a sentence ("52 minutes ago"), `moment` a point in time ("4 Nov, 11:10"; "10 Sep 2025, 09:30" in another year), `date` the day alone ("4 Nov"). Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. Absent: the value is shown as it came. | `age` \| `ago` \| `moment` \| `date` |
| items[].href | no | makes the value a link: a page of this app (`/blueprints/ns/name`) opens through the router in the same tab; anything else opens in a new tab | string |
| items[].label | yes | the label of the item | string |
| items[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| items[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| items[].tags | no | the value as tags, one antd Tag per string, in the order given, wrapping onto more lines where the cell is narrow (a list of names, labels or capabilities). Replaces `value` when present, and is shown before `lines`. Each is plain text, data and not translated: never HTML or markdown. | array |
| items[].tagColor | no | with `tags`: the colour of every tag, a KRATEO PALETTE name (gray, red, orange, green, blue, primary…), resolved for the light or dark mode. Absent: the tags are neutral. | string |
| items[].lines | no | the value as a list of lines, one list item each, in the order given. Replaces `value` when present. Each line is plain text: never HTML or markdown, and `{...}` is shown as written. | array |
| items[].lines[].text | yes | the line | string |
| items[].lines[].note | no | secondary text under this line | string |
| items[].lines[].noteKey | no | the i18n message key for `note`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `note` is shown, so keep writing it. | string |
| items[].lines[].noteParams | no | the values for the placeholders of the message `noteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noteKey`; if the message needs a value that is not here, `note` is shown. | object |
| items[].note | no | secondary (muted) text under the whole value of the item | string |
| items[].noteKey | no | the i18n message key for `note`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `note` is shown, so keep writing it. | string |
| items[].noteParams | no | the values for the placeholders of the message `noteKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noteKey`; if the message needs a value that is not here, `note` is shown. | object |
| items[].section | no | (variant:form only) the section this property is grouped under — e.g. a nested object's top-level key; empty/absent = the ungrouped top section | string |
| items[].sectionParams | no | the values for the placeholders of the message `sectionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `sectionKey`; if the message needs a value that is not here, `section` is shown. | object |
| items[].sectionKey | no | the i18n message key for `section`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `section` is shown, so keep writing it. | string |
| items[].span | no | how many columns this item spans (antd Descriptions item `span`) | integer |
| items[].valueStyle | no | `variant: form` only: how the value is set. `code`, when absent: the monospace the form variant draws every value in (a name, an id, a path). `text`: the plain body font, wrapping at spaces, for a value that is a sentence (a check's result, "Upgrades are blocked until the controller runs"). The default variant draws every value in the body font already, so it ignores this. | `code` \| `text` |
| items[].value | no | the value of the item (rendered as the antd Descriptions item children). Required unless `lines` is given. For a value a RESTAction builds that has words in it ("Fires when …", "Opens incidents: Yes"), write the English sentence here and name its catalog message in `valueKey`, with `valueParams` for its placeholders: the viewer reads it in their language and this literal is the fallback. `valueKey` is read only beside a `value` that is a string. | string |
| items[].valueKey | no | the i18n message key for `value`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `value` is shown, so keep writing it. | string |
| items[].valueParams | no | the values for the placeholders of the message `valueKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `valueKey`; if the message needs a value that is not here, `value` is shown. | object |
| size | no | the size of the description list | `default` \| `middle` \| `small` |
| title | no | the title displayed above the description list | string |
| titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| variant | no | rendering style. 'default' = antd Descriptions definition list; 'form' = read-only mirror of the create Form's property layout — each item a connector-rail field (bold label above a mono value), grouped into sections by the item's `section` (nested objects each become a labelled section) | `default` \| `form` |


[Examples](../src/examples/widgets/Descriptions/Descriptions.example.yaml)

---

### Divider

Divider separates content with a horizontal rule and optional label

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| label | no | optional text shown on the divider | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| titlePlacement | no | where the label sits (antd Divider `titlePlacement`; antd 6 renamed from `orientation`) | `left` \| `right` \| `center` |
| dashed | no | render a dashed line | boolean |
| plain | no | render the label in a plain (non-bold) style | boolean |


[Examples](../src/examples/widgets/Divider/Divider.example.yaml)

---

### Dropdown

name of the k8s Custom Resource

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| allowedResources | yes | the list of resources that are allowed to be children of this widget or referenced by it | array |
| ariaLabel | yes | What the trigger is called for a screen reader and in its tooltip, for example "More actions". Required: the trigger is an icon with no visible text unless `label` is set. | string |
| ariaLabelParams | no | the values for the placeholders of the message `ariaLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `ariaLabelKey`; if the message needs a value that is not here, `ariaLabel` is shown. | object |
| ariaLabelKey | no | the i18n message key for `ariaLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `ariaLabel` is shown, so keep writing it. | string |
| label | no | Optional visible text beside the trigger's ellipsis icon. Leave unset for the compact icon-only trigger. | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| placement | no | Where the menu opens relative to the trigger (antd Dropdown placement). Default `bottomRight`. | `bottomLeft` \| `bottomRight` \| `topLeft` \| `topRight` |
| keepMounted | no | Draw the held Buttons from the start, out of sight, instead of when the menu is first opened. Set it when something other than a click on the menu has to be able to press one: a Button is only a control the page can be driven through (Agentiko presses it on the person's behalf) while it is mounted. It costs one widget read per item at page load, so leave it unset for a menu nothing else presses. | boolean |
| items | yes | The Button widgets the menu holds, in order. Each is rendered as the real Button widget, so its action, confirmation and permission behaviour are unchanged. | array |
| items[].resourceRefId | yes | Handle of the child to render here, matching an `id` in spec.resourcesRefs. | string |

---

### Filters

Widget kind. Always Filters.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| allowedResources | no | the resource plurals this container may hold as children. Typed loosely on purpose — the per-widget enums drifted and enforced nothing; containment is checked by the chart lint (design rule X5) against the real widget registry. | array |
| items | yes | resourceRefIds of form-control widgets (Input/Select/Switch/DatePicker/…) composed as filter fields. Each control's `name` is the dotted data path it filters; the match strategy is inferred from the value type. | array |
| items[].resourceRefId | yes | the identifier of the form-control widget to render as a filter field | string |
| prefix | yes | the prefix used to share filter values with the widgets being filtered | string |


[Examples](../src/examples/widgets/Filters/Filters.example.yaml)

---

### Flex

name of the k8s Custom Resource

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| allowedResources | yes | the list of resources that are allowed to be children of this widget or referenced by it | array |
| vertical | no | antd Flex vertical (column direction) | boolean |
| justify | no | antd Flex justify (CSS justify-content) | `flex-start` \| `flex-end` \| `center` \| `space-between` \| `space-around` \| `space-evenly` |
| align | no | antd Flex align (CSS align-items) | `flex-start` \| `flex-end` \| `center` \| `stretch` \| `baseline` |
| gap | no | antd Flex gap: a SizeType preset string (small/middle/large) or a numeric pixel value | string | integer |
| wrap | no | antd Flex wrap | boolean |
| role | no | ARIA role of the Flex element (antd Flex renders a div and passes it through). `search` makes a filter bar a search landmark, `region` a named section, `group` and `toolbar` a set of related controls, and `status` a polite live region, for a result count that should be announced when it changes. Absent, the Flex has no role. | `group` \| `region` \| `search` \| `status` \| `toolbar` |
| ariaLabel | no | accessible name of the Flex element (`aria-label`), e.g. "Filter incidents". A `search` or `region` landmark needs one to be told apart from the page's others. | string |
| ariaLabelParams | no | the values for the placeholders of the message `ariaLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `ariaLabelKey`; if the message needs a value that is not here, `ariaLabel` is shown. | object |
| ariaLabelKey | no | the i18n message key for `ariaLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `ariaLabel` is shown, so keep writing it. | string |
| queryDefaults | no | address parameters this Flex puts in the address when the page is opened without them, once per browser session: a person's own default Namespace (`projects`), say, filled from their saved settings by a widgetDataTemplate. A parameter the address already carries is left alone, and so is one the person has since cleared: the default applies on the first landing of the session only, never again after a change they made. Meant for the Flex that is a page's root. | array |
| queryDefaults[].name | yes | the address parameter, as the page's widgets read it (`projects`) | string |
| queryDefaults[].value | yes | the value to put there, comma-joined for a list (`team-a,team-b`). Empty: nothing is applied. | string |
| items | yes | the child widgets rendered inside the Flex | array |
| items[].resourceRefId | yes | Handle of the child to render here, matching an `id` in spec.resourcesRefs. | string |
| items[].showFrom | no | An ISO (RFC 3339) time. The child is shown from this instant on and not before, judged by the browser's clock, so it changes with the page open and is right however long the page was cached. Set both showFrom and showUntil for a window. A value that does not parse is ignored (the child stays). | string |
| items[].showUntil | no | An ISO (RFC 3339) time. The child is shown until this instant and not after, judged by the browser's clock, so it changes with the page open and is right however long the page was cached. A value that does not parse is ignored (the child stays). | string |


[Examples](../src/examples/widgets/Flex/Flex.example.yaml)

---

### FlowChart

FlowChart represents a Kubernetes composition as a directed graph. Each node represents a resource, and edges indicate parent-child relationships

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| data | yes | list of kubernetes resources and their relationships to render as nodes in the flow chart | array |
| data[].date | no | optional date value to be shown in the node, formatted as ISO 8601 string | string |
| data[].detail | no | architecture variant: the one line under the name, such as the readiness field and its value, a count, or what the node waits for | string |
| data[].detailParams | no | the values for the placeholders of the message `detailKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `detailKey`; if the message needs a value that is not here, `detail` is shown. | object |
| data[].detailKey | no | the i18n message key for `detail`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `detail` is shown, so keep writing it. | string |
| data[].exception | no | architecture variant: the one marker a node carries, and only when something needs attention | object |
| data[].exception.label | yes | the Kubernetes condition that is not true | `NotReady` \| `NotSynced` |
| data[].exception.reason | no | the condition's reason | string |
| data[].exception.message | no | the condition's message | string |
| data[].icon | no | custom icon displayed for the resource node | object |
| data[].icon.name | no | FontAwesome icon class name (e.g. 'fa-check') | string |
| data[].icon.color | no | the icon's background: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode | `success` \| `warning` \| `error` \| `info` \| `primary` \| `gray` \| `faint` \| `green` \| `orange` \| `red` \| `blue` \| `violet` \| `cyan` \| `magenta` \| `olive` \| `slate` \| `gold` \| `amber` \| `teal` \| `darkBlue` |
| data[].icon.message | no | optional tooltip message displayed on hover | string |
| data[].icon.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| data[].icon.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| data[].statusIcon | no | custom status icon displayed alongside resource info | object |
| data[].statusIcon.name | no | FontAwesome icon class name representing status | string |
| data[].statusIcon.color | no | the status icon's background: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode | `success` \| `warning` \| `error` \| `info` \| `primary` \| `gray` \| `faint` \| `green` \| `orange` \| `red` \| `blue` \| `violet` \| `cyan` \| `magenta` \| `olive` \| `slate` \| `gold` \| `amber` \| `teal` \| `darkBlue` |
| data[].statusIcon.message | no | optional tooltip message describing the status | string |
| data[].statusIcon.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| data[].statusIcon.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| data[].kind | yes | kubernetes resource type (e.g. Deployment, Service) | string |
| data[].name | yes | name of the resource | string |
| data[].names | no | architecture variant: every object this node stands for, by its FULL name. The node's `name` is a DISPLAY string (the composition's own prefix elided, a range written first … last), so before this field the full name existed nowhere the browser could reach and the hover tooltip could only repeat the short form. Presentation belongs to the renderer: this carries the data. Absent on a chart rendered before portal 1.8.74, where `name` is all there is. | array |
| data[].namespace | no | namespace in which the resource is defined | string |
| data[].parentRefs | no | list of parent resources used to define graph relationships | array |
| data[].parentRefs[].date | no | optional date value to be shown in the node, formatted as ISO 8601 string | string |
| data[].parentRefs[].icon | no | custom icon for the parent resource | object |
| data[].parentRefs[].icon.name | no | FontAwesome icon class name | string |
| data[].parentRefs[].icon.color | no | the icon's background: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode | `success` \| `warning` \| `error` \| `info` \| `primary` \| `gray` \| `faint` \| `green` \| `orange` \| `red` \| `blue` \| `violet` \| `cyan` \| `magenta` \| `olive` \| `slate` \| `gold` \| `amber` \| `teal` \| `darkBlue` |
| data[].parentRefs[].icon.message | no | optional tooltip message | string |
| data[].parentRefs[].icon.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| data[].parentRefs[].icon.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| data[].parentRefs[].statusIcon | no | custom status icon for the parent resource | object |
| data[].parentRefs[].statusIcon.name | no | FontAwesome icon class name | string |
| data[].parentRefs[].statusIcon.color | no | the status icon's background: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode | `success` \| `warning` \| `error` \| `info` \| `primary` \| `gray` \| `faint` \| `green` \| `orange` \| `red` \| `blue` \| `violet` \| `cyan` \| `magenta` \| `olive` \| `slate` \| `gold` \| `amber` \| `teal` \| `darkBlue` |
| data[].parentRefs[].statusIcon.message | no | optional tooltip message | string |
| data[].parentRefs[].statusIcon.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| data[].parentRefs[].statusIcon.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| data[].parentRefs[].inferred | no | true when this relationship is inferred rather than declared by the resource itself (a name or label match, not an owner reference): the edge from this parent is drawn dashed, and a legend entry, "inferred reference", says what the dashed line means. Absent or false: a solid edge, as before. In the architecture variant an edge into a withheld node is dashed too, and a dependency that is both is drawn once. | boolean |
| data[].parentRefs[].kind | no | resource type of the parent | string |
| data[].parentRefs[].name | no | name of the parent resource | string |
| data[].parentRefs[].namespace | no | namespace of the parent resource | string |
| data[].parentRefs[].parentRefs | no | nested parent references for recursive relationships | array |
| data[].parentRefs[].resourceVersion | no | internal version string of the parent resource | string |
| data[].parentRefs[].uid | no | unique identifier of the parent resource | string |
| data[].parentRefs[].version | no | api version of the parent resource | string |
| data[].resourceVersion | no | internal version string of the resource | string |
| data[].state | no | architecture variant: where this resource is in the composition's sequence | `done` \| `waiting` \| `withheld` \| `unreadable` \| `unavailable` \| `unknown` |
| data[].uid | yes | unique identifier of the resource | string |
| data[].version | no | api version of the resource | string |
| direction | no | architecture variant: which way the graph runs. LR, when absent: one column per rank, left to right. TB: one row per rank, top to bottom, for a box narrower than the chain is long; the drawing is then as wide as its broadest row. The resource variant ignores it. | `LR` \| `TB` |
| density | no | architecture variant: the card size. regular, when absent: 240x84, with the kind, the name and the detail line. compact: 180x56, with the name on up to two lines and then cut with an ellipsis (the full name and the kind in its tooltip), the detail line, and an exception drawn as the dot alone; closer gaps between cards. The resource variant ignores it. | `regular` \| `compact` |
| variant | no | resource: one node per live object, the original card. architecture: one node per resource a chart declares, drawn in the state the composition is in | `resource` \| `architecture` |


[Examples](../src/examples/widgets/FlowChart/FlowChart.example.yaml)

---

### Form

name of the k8s Custom Resource

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| actions | no | the actions of the widget | object |
| actions.rest | no | rest api call actions triggered by the widget | array |
| actions.rest[].id | yes | unique identifier for the action | string |
| actions.rest[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| actions.rest[].target | no | builds the object this action writes to from the row it was fired on, so ONE row action serves a list of mixed kinds (Pause on every row of the Compositions list). Each value is text with `${field}` placeholders of the row (a Table or Listy row action; the fields are the row's own values). Without a `resourceRefId` the target is the whole destination: give it a `verb` and the action's own `payload` (no ref is declared, so there is nothing for snowplow to filter on a placeholder). With one, the ref's verb and payload are used and only its path is replaced by the target. A row on which any placeholder has no plain value gets NO action (it is not drawn), and if one is fired anyway nothing is sent and the person is told: a write never goes to a half-built target. Confirmations (including typeToConfirm), `disabledWhenKey` and `disabledReason` work unchanged, and the write is made with the caller's own permissions. | object |
| actions.rest[].target.verb | no | the write's verb when the action names no `resourceRefId`. With a `resourceRefId` it is ignored: the ref's verb is used. | `POST` \| `PUT` \| `PATCH` \| `DELETE` |
| actions.rest[].target.apiVersion | yes | the object's apiVersion, e.g. `${apiVersion}` (`group/version`, or `v1` for the core group) | string |
| actions.rest[].target.resource | yes | the object's plural resource name, e.g. `${resource}` | string |
| actions.rest[].target.name | yes | the object's name, e.g. `${name}` | string |
| actions.rest[].target.namespace | no | the object's namespace, e.g. `${namespace}`. Leave it out for a cluster-scoped object. | string |
| actions.rest[].target.subresource | no | optional: a SUBRESOURCE of the object, e.g. `status`, so a write that must go to the subresource (approving or revoking an object by a PATCH on its `status`) reaches it. Passed to snowplow's `/call` as the `subresource` query parameter, which bypasses the cache for it. One path segment: lowercase letters, digits and `-`, starting and ending with a letter or digit (no `/`, `?`, `#` or `%`); anything else makes the target unbuildable and nothing is sent. A step-up policy that gates the write must name it `<resource>/<subresource>` (e.g. `grants/status`); one that names only `<resource>` does not cover it. Unset: no subresource, the write goes to the object as it always did. | string |
| actions.rest[].requireConfirmation | no | whether user confirmation is required before triggering the action | boolean |
| actions.rest[].confirmation | no | the words of the confirmation this action opens before it runs, written for the person deciding. It does not add a dialog: it changes the words of the one write confirmation that opens anyway (every POST, PUT, PATCH and DELETE, and a read-only action with requireConfirmation). When set, that dialog shows this title, message, optional alert and OK label, and folds its own technical facts (verb, resource, cluster, namespace and the YAML it will send) under a collapsed "What will be sent" disclosure. Without it, the dialog shows those facts as its body. Like any widgetData field it can be filled from widgetDataTemplate (forPath: actions.rest[0].confirmation). | object |
| actions.rest[].confirmation.title | yes | the dialog title: a question naming what will happen, e.g. "Uninstall my-blueprint?" | string |
| actions.rest[].confirmation.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.rest[].confirmation.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.rest[].confirmation.message | yes | one or two sentences under the title saying what the action does, e.g. "This removes the blueprint my-blueprint from the Platform." | string |
| actions.rest[].confirmation.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| actions.rest[].confirmation.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| actions.rest[].confirmation.alert | no | an antd Alert under the message, for what the person should know before confirming (e.g. the compositions created from a blueprint). Leave it out when there is nothing to say. | object |
| actions.rest[].confirmation.alert.type | yes | the Alert's type: warning (amber), info or error | `warning` \| `info` \| `error` |
| actions.rest[].confirmation.alert.message | yes | the Alert's text, e.g. "1 composition was created from it." | string |
| actions.rest[].confirmation.alert.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| actions.rest[].confirmation.alert.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| actions.rest[].confirmation.alert.items | no | the objects the Alert is about, one line each under its text | array |
| actions.rest[].confirmation.alert.items[].label | yes | the object's name | string |
| actions.rest[].confirmation.alert.items[].href | no | where the label links to; it opens in a new tab, so the confirmation stays open | string |
| actions.rest[].confirmation.alert.items[].tag | no | a short neutral tag after the label, e.g. the object's own state word (Ready, Paused) | string |
| actions.rest[].confirmation.alert.items[].tagParams | no | the values for the placeholders of the message `tagKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tagKey`; if the message needs a value that is not here, `tag` is shown. | object |
| actions.rest[].confirmation.alert.items[].tagKey | no | the i18n message key for `tag`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tag` is shown, so keep writing it. | string |
| actions.rest[].confirmation.changes | no | the form values this confirmation lists as old to new, one line each, so the person sees what a Save changes. Each entry names a field of the submitting Form and the words the person knows it by. The Form fills `from` (what the form opened with) and `to` (what is being saved) when it submits, and the dialog lists only the entries whose value changed. An action no Form submits has no form values, so lists nothing. | array |
| actions.rest[].confirmation.changes[].name | yes | the Form field's name: the key the Form collects the value under | string |
| actions.rest[].confirmation.changes[].label | yes | what the person calls the field, e.g. "Primary colour" | string |
| actions.rest[].confirmation.changes[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| actions.rest[].confirmation.changes[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| actions.rest[].confirmation.changes[].from | no | filled in by the Form, not authored: the value the form opened with; empty when the field had none | string |
| actions.rest[].confirmation.changes[].to | no | filled in by the Form, not authored: the value being saved; empty when the field is now empty | string |
| actions.rest[].confirmation.typeToConfirm | no | asks the person to type a name before the OK button is enabled, so a destructive action cannot be confirmed by habit. The dialog shows an input labelled with the name to type; OK stays disabled until the typed text equals `value` exactly (surrounding spaces are ignored, capitals count). The dialog's own words come from the catalog, not from here. `value` may contain `${field}` placeholders, filled at click time from the row the action was fired on (Table and Listy rowActions) or from the submitting Form's values, so one action serves every row; a field that holds a list is said the way a person would ("a, b and c", "a, b, c and 4 more", "none"), never as JSON; the same `${field}` placeholders work in this confirmation's title, message, alert and OK label, and in the values of its `...Params`. If a placeholder in `value` cannot be filled, the action does not run and the person is told so: the gate is never dropped. | object |
| actions.rest[].confirmation.typeToConfirm.value | yes | the exact text the person must type, e.g. the object's name, or `${name}` to take it from the clicked row | string |
| actions.rest[].confirmation.okLabel | yes | the OK button's label: the verb the action performs, e.g. "Uninstall". The button is danger-styled when the write deletes, as without a confirmation | string |
| actions.rest[].confirmation.okLabelParams | no | the values for the placeholders of the message `okLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okLabelKey`; if the message needs a value that is not here, `okLabel` is shown. | object |
| actions.rest[].confirmation.okLabelKey | no | the i18n message key for `okLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okLabel` is shown, so keep writing it. | string |
| actions.rest[].errorMessage | no | a message that will be displayed inside a toast in case of error | string |
| actions.rest[].errorMessageParams | no | the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown. | object |
| actions.rest[].errorMessageKey | no | the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it. | string |
| actions.rest[].errorMessageCases | no | what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change. | array |
| actions.rest[].errorMessageCases[].status | no | the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status. | string |
| actions.rest[].errorMessageCases[].when | no | a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone. | string |
| actions.rest[].errorMessageCases[].key | yes | the i18n message key of the sentence to show, as `<area>.<widget>.<field>`. | string |
| actions.rest[].errorMessageCases[].params | no | the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives. | object |
| actions.rest[].errorMessageCases[].fallback | no | the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`. | string |
| actions.rest[].fanOutPath | no | name of an ARRAY field in the submitted values: the action fans out into ONE ordered write per element (for each write, that field is replaced by the single element before payload/payloadToOverride interpolation). The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics); onEventNavigateTo is not supported on a fan-out action | string |
| actions.rest[].ops | no | ordered list of DISTINCT writes applied as ONE gated set (e.g. one Form submit creating a Role AND its RoleBinding): each op resolves its OWN resourceRefId (verb + path + payload base) and builds its OWN payload/payloadToOverride against the SAME submitted values. The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics). Mutually exclusive with fanOutPath; onEventNavigateTo is not supported on a multi-op action. The action's own top-level payload/payloadToOverride are IGNORED when ops is present and its top-level resourceRefId is ignored for dispatch (it must still name a valid resource ref — point it at the first op's) | array |
| actions.rest[].ops[].resourceRefId | yes | the identifier of the resource ref this op targets: its verb (must be mutating), path and payload base | string |
| actions.rest[].ops[].fanOutPath | no | name of an ARRAY field in the submitted values: this op expands into ONE write per element, in the array's order (for each write that field is replaced by the single element before payload/payloadToOverride interpolation), e.g. one DELETE per access grant beside the DELETE of the user. An array with nothing in it adds no write. Absent: the op is one write. Not the action's own top-level fanOutPath, which stays exclusive with ops | string |
| actions.rest[].ops[].payload | no | static payload sent with this op's request | object |
| actions.rest[].ops[].payloadToOverride | no | list of this op's payload fields to override dynamically (values interpolate against the same submitted values as every other op) | array |
| actions.rest[].ops[].payloadToOverride[].name | yes | name of the field to override | string |
| actions.rest[].ops[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| actions.rest[].successMessage | no | a message that will be displayed inside a toast in case of success | string |
| actions.rest[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| actions.rest[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| actions.rest[].verify | no | makes the action check that a write really took effect, for a server that answers 2xx while silently ignoring part of the request (a CRD that prunes a field it does not know, say). A `${…}` jq expression evaluated after a 2xx over the same input as `successMessage`: the object the server answered is `.response`, the request body is `.json`. The check passes only when the result is exactly `true`; `false`, any other value, or an expression that fails to evaluate is a failed check. Write a comparison (`==`, `!=`, `and`, `//`), never an expression that returns text: the answer is read as JSON, so the text "true" would also read as true. Wanting a field set: `${ .response.spec.disabled == true }`; wanting it false or removed: `${ (.response.spec.disabled // false) != true }`. When the check fails the person gets a WARNING with `verifyFailedMessage` instead of the success toast, and nothing that follows only a success (navigating away, closing the form) happens; the page is refreshed as after any write. Applies to a single write: it is refused with `ops`, `fanOutPath` or `onEventNavigateTo`. | string |
| actions.rest[].verifyFailedMessage | no | what the warning says when `verify` fails. Unset: a generic text saying the write was accepted but the change did not take effect. Like `successMessage` it may be a `${…}` jq expression. | string |
| actions.rest[].verifyFailedMessageKey | no | the i18n message key for `verifyFailedMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `verifyFailedMessage` is shown, so keep writing it. | string |
| actions.rest[].verifyFailedMessageParams | no | the values for the placeholders of the message `verifyFailedMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `verifyFailedMessageKey`; if the message needs a value that is not here, `verifyFailedMessage` is shown. | object |
| actions.rest[].confirmAgentOnly | no | for a write to the person's OWN preferences (their saved layout, say): a click the person makes writes at once, with no write confirmation, because they just chose it on the page. The same action pressed on their behalf by an agent (Agentiko) keeps the standard write confirmation, with the words of `confirmation`. The write is audited either way, and carries no confirmation id when nobody confirmed it. Leave it unset for anything that is not the person's own setting. | boolean |
| actions.rest[].undo | no | makes the success toast carry an Undo button. Pressed, it sends the SAME request again (same target, verb and payload) with the fields of `restore` put back, so it undoes what the action replaced: give it the values as they were, which a widgetDataTemplate fills from the data (forPath: actions.rest[0].undo.restore). The values are literal text, never `${…}`. The toast stays for ten seconds, or until Undo is pressed. Undo is a write like any other: it is audited and, unless the action sets `confirmAgentOnly`, it asks for the standard write confirmation. | object |
| actions.rest[].undo.label | no | the Undo button's text. Absent, "Undo". | string |
| actions.rest[].undo.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| actions.rest[].undo.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| actions.rest[].undo.restore | yes | the payload fields the undo puts back, each as it was before the action | array |
| actions.rest[].undo.restore[].name | yes | path of the field in the request body | string |
| actions.rest[].undo.restore[].value | yes | the field's value as it was, as literal text | string |
| actions.rest[].onSuccessNavigateTo | no | url to navigate to after successful execution | string |
| actions.rest[].onSuccessSetExtras | no | extras the page's other widgets read, set from the answer once the write succeeded: key -> a `${…}` jq expression over the same input as `successMessage` (the object the server answered is `.response`, the request body is `.json`), or plain text kept as written. They live in this page's memory only: never in the address bar or the history, never stored, and they ride in the body of the sibling widgets' reads, not their URL. A value that is a string, number or boolean is kept as text; anything else is kept as its JSON text. Each value is cut at 512 characters and at most 16 keys are kept, so put a flag or a short message here and a long result in a stored object the sibling reads. A sibling reads them as `.<key>` in its `widgetDataTemplate` (snowplow merges extras into the top level of the template data, and a key the data already has wins over an extra of the same name, so choose names the page's RESTActions do not use); setting one reloads every widget on the page. `slice` and `error` are refused, and so is any name a RESTAction on the page uses as a stage name or `errorKey` (snowplow answers that read with a 400): give the keys a distinctive prefix, such as `probe` Leaving the page clears them all, and a Form's `clearExtrasOnEdit` clears chosen ones when a value is edited. Nothing is set when the write fails (see `onErrorSetExtras`). Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| actions.rest[].onErrorSetExtras | no | the same as `onSuccessSetExtras`, for a write the server refused: key -> a `${…}` jq expression over the error body as `.response` (and the request body as `.json`), or plain text. Lets a sibling widget show why a probe failed. A transport failure with no answer sets nothing. Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| actions.rest[].onEventNavigateTo | no | conditional navigation triggered by a specific event | object |
| actions.rest[].onEventNavigateTo.eventReason | yes | identifier of the awaited event reason | string |
| actions.rest[].onEventNavigateTo.url | yes | url to navigate to when the event is received | string |
| actions.rest[].onEventNavigateTo.timeout | no | the timeout in seconds to wait for the event | integer |
| actions.rest[].onEventNavigateTo.reloadRoutes | no | Re-fetch the route table before navigating. Set it when the action creates its own destination — publishing a new page, for example — so the route exists by the time the navigation happens. | boolean |
| actions.rest[].onEventNavigateTo.loadingMessage | no | message to display while waiting for the event | string |
| actions.rest[].onEventNavigateTo.loadingMessageParams | no | the values for the placeholders of the message `loadingMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `loadingMessageKey`; if the message needs a value that is not here, `loadingMessage` is shown. | object |
| actions.rest[].onEventNavigateTo.loadingMessageKey | no | the i18n message key for `loadingMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `loadingMessage` is shown, so keep writing it. | string |
| actions.rest[].type | yes | type of action to execute | `rest` |
| actions.rest[].headers | yes | array of headers as strings, format 'key: value' | array |
| actions.rest[].payload | no | static payload sent with the request | object |
| actions.rest[].payloadToOverride | no | list of payload fields to override dynamically | array |
| actions.rest[].payloadToOverride[].name | yes | name of the field to override | string |
| actions.rest[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| actions.rest[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.rest[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.copy | no | copy-to-clipboard actions: copy a value the page holds, with a toast that says so. Fire one from a Button (`clickActionId`) or a Table or Listy row action (`rowActions[].actionId`); nothing is sent to the server. | array |
| actions.copy[].id | yes | unique identifier for the action | string |
| actions.copy[].type | yes | type of copy action | `copy` |
| actions.copy[].text | yes | the exact text to put on the clipboard (a manifest, a command, a URL, an id). Fill it from data like any widgetData field (widgetDataTemplate, forPath: actions.copy[0].text). On a row action it may carry `${field}` placeholders, filled from the row the action was fired on; a placeholder with no plain value (missing, or a list) copies nothing and says so, never a half-filled text. | string |
| actions.copy[].successMessage | no | what the toast says once the text is copied. Unset: "Copied to the clipboard." | string |
| actions.copy[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| actions.copy[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| actions.navigate | no | client-side navigation actions | array |
| actions.navigate[].id | yes | unique identifier for the action | string |
| actions.navigate[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.navigate[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.navigate[].path | no | the identifier of the route to navigate to | string |
| actions.navigate[].pathValueKey | no | the key of a field of the row this action is fired from whose WHOLE value is the destination: an external URL (a change request, a ticket) or a route the server built. Used in place of `path`, so a `${field}` placeholder is not read as an expression. Only an http(s) URL (opened in a new tab with `noopener noreferrer`) or an in-app route (starts with a single `/`) is followed; any other value (`javascript:`, `data:`, `//host`), an empty one, or an action fired from no row is refused with one sentence and goes nowhere. Wins over `path` when both are set. | string |
| actions.navigate[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| actions.navigate[].requireConfirmation | no | whether user confirmation is required before navigating | boolean |
| actions.navigate[].type | yes | type of navigation action | `navigate` |
| actions.openDrawer | no | actions to open side drawer components | array |
| actions.openDrawer[].id | yes | unique identifier for the drawer action | string |
| actions.openDrawer[].type | yes | type of drawer action | `openDrawer` |
| actions.openDrawer[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| actions.openDrawer[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| actions.openDrawer[].size | no | drawer size to be displayed | `default` \| `large` |
| actions.openDrawer[].title | no | title shown in the drawer header | string |
| actions.openDrawer[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.openDrawer[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.openDrawer[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| actions.openDrawer[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.openDrawer[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.openModal | no | actions to open modal dialog components | array |
| actions.openModal[].id | yes | unique identifier for the modal action | string |
| actions.openModal[].type | yes | type of modal action | `openModal` |
| actions.openModal[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| actions.openModal[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| actions.openModal[].title | no | title shown in the modal header | string |
| actions.openModal[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.openModal[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.openModal[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| actions.openModal[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.openModal[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.openModal[].customWidth | no | the custom width of the value, which should be used by setting the 'custom' value inside the 'size' property | string |
| actions.openModal[].size | no | sets the Modal size, 'default' is 520px, 'large' is 80% of the screen width, 'fullscreen' is 100% of the screen width, 'custom' should be used with the 'customWidth' property | `default` \| `large` \| `fullscreen` \| `custom` |
| allowedResources | no | the resource plurals this container may hold as children. Typed loosely on purpose — the per-widget enums drifted and enforced nothing; containment is checked by the chart lint (design rule X5) against the real widget registry. | array |
| autocomplete | no | Configuration for the Autocomplete form fields. The field options could be configured using enum values coming from the schema or via an API call made using a RESTAction which sould be defined below. The RESTActions shuold contain a `status` field, which is an array of object with the `{ label, value }` format.  | array |
| autocomplete[].extra | no | parameter to be added to the RESTAction call | object |
| autocomplete[].extra.key | yes | the key of the additional parameter | string |
| autocomplete[].name | yes | the name of the autocomplete field | string |
| autocomplete[].resourceRefId | no | the identifier of the RESTAction that should be called to retrieve autocomplete data | string |
| autocomplete[].closed | no | true: only a listed value is accepted (a select); false: the list suggests and typed text is kept. Default false (the previous frontend rendered autocomplete fields as an autocomplete) | boolean |
| autocomplete[].minChars | no | with `extra`: the typed text is sent once it has this many characters. Default 2 | integer |
| autocomplete[].fallback | no | `manual`: a closed field whose options cannot be loaded (the RESTAction fails, or answers an empty list) takes a typed value instead of blocking the form | `manual` |
| buttonConfig | no | custom labels and icons for form buttons | object |
| buttonConfig.extraRefIds | no | resourceRefIds of widgets (e.g. Buttons) drawn in the action bar, left of the secondary and primary buttons, in this order. Each one is a nested widget with its own actions, permissions and loading state: the form does not submit for it, and it does not read or pass the form's values (a page that needs the form's state uses extras and routes). Each id is resolved through the form's own `resourcesRefs`; an id that names no ref, or a ref the caller is not allowed to read, is left out, and the bar is then as it would be without it. Use it for a further action beside Submit, such as a read that checks the state again | array |
| buttonConfig.primary | no | primary button configuration | object |
| buttonConfig.primary.label | no | text label for primary button | string |
| buttonConfig.primary.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| buttonConfig.primary.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| buttonConfig.primary.icon | no | icon name for primary button | string |
| buttonConfig.primary.danger | no | when true, the primary (submit) button is drawn as antd's danger button: for a form whose submit is destructive (Reject, Delete). It marks the button only: it asks nothing and blocks nothing (a typed confirmation, `typedConfirmation`, is the way to ask). Absent or false: the button is drawn as before, danger-styled only by `typedConfirmation` | boolean |
| buttonConfig.primary.block | no | when true, the primary button spans the whole action bar (antd Button `block`), with any other button stacked above it | boolean |
| buttonConfig.primary.size | no | antd Button `size` of the primary button | `small` \| `middle` \| `large` |
| buttonConfig.secondary | no | secondary button configuration | object |
| buttonConfig.secondary.label | no | text label for secondary button | string |
| buttonConfig.secondary.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| buttonConfig.secondary.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| buttonConfig.secondary.icon | no | icon name for secondary button | string |
| buttonConfig.secondary.navigateTo | no | when set, the secondary button is a Cancel that navigates to this route (SPA) instead of resetting the form | string |
| buttonConfig.secondary.navigateBack | no | when true, the secondary button is a Cancel that goes back one step in the app's own history, to where the person started (a dashboard, an alert, a blueprint page, the page whose header opened a picker). With no step back inside the app (a deep link from an email or another site, a direct page load) it goes to `navigateTo` instead; with neither it resets the form as it does without this. Opening or closing a drawer or dialog is not a history step. | boolean |
| buttonConfig.secondary.closesDialog | no | when true and the form is shown in a dialog (a Modal opened by an openModal action), the secondary button is a Cancel that closes that dialog instead of resetting the form; with no `label` it reads Cancel. Ignored outside a dialog, where the button resets as usual. | boolean |
| buttonConfig.secondary.hidden | no | when true, the secondary button (Reset, or the Cancel of `navigateTo`) is not shown | boolean |
| buttonConfig.draft | no | draft button configuration — only rendered when widgetData.draftActionId is also set; clicking it persists the current (un-validated) field values via that action | object |
| buttonConfig.draft.label | no | text label for draft button | string |
| buttonConfig.draft.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| buttonConfig.draft.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| buttonConfig.draft.icon | no | icon name for draft button | string |
| buttonConfig.review | no | Configure-step button label when reviewBeforeSubmit is set (the button that opens the in-place Review; default 'Review →') | object |
| buttonConfig.review.label | no | text label for the Review button | string |
| buttonConfig.review.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| buttonConfig.review.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| buttonConfig.reviewBack | no | Review-step back button label when reviewBeforeSubmit is set (returns to editing; default '← Back to edit') | object |
| buttonConfig.reviewBack.label | no | text label for the back-to-edit button | string |
| buttonConfig.reviewBack.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| buttonConfig.reviewBack.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| checkboxes | no | boolean fields drawn as a Checkbox whose text is the field's label (its schema `title`, else its key), where a boolean is otherwise a Switch. The label is plain text; one phrase of it can be a link. A REQUIRED checkbox must be ticked to submit | array |
| checkboxes[].name | yes | the dotted path of a boolean field; an entry naming any other field is ignored | string |
| checkboxes[].link | no | one link in the label: the first occurrence of `text` in the label becomes a link to `href`, opened in a new tab (when `text` is not in the label, the link follows it) | object |
| checkboxes[].link.text | yes | the phrase of the label that is the link | string |
| checkboxes[].link.textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| checkboxes[].link.textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| checkboxes[].link.textLocales | no | the phrase per locale, for a link whose phrase an installation gives verbatim in each language (`{"en": "privacy policy", "it": "informativa sulla privacy"}`). The viewer's locale picks the entry, else `en`, else `text`. Not read beside a `textKey`. | object |
| checkboxes[].link.href | yes | an http(s) or mailto URL, or a path on the portal (`/…`), with no whitespace or control characters; any other is not drawn as a link | string |
| checkboxes[].requiredMessage | no | the message under a required checkbox left unticked | string |
| checkboxes[].requiredMessageParams | no | the values for the placeholders of the message `requiredMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `requiredMessageKey`; if the message needs a value that is not here, `requiredMessage` is shown. | object |
| checkboxes[].requiredMessageKey | no | the i18n message key for `requiredMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `requiredMessage` is shown, so keep writing it. | string |
| checkboxes[].hideOptionalMark | no | `true`: no "(optional)" after this checkbox when it is optional and the form has `requiredMark: optional` — for a box whose sentence already says it is a choice. A required checkbox is unaffected | boolean |
| dependencies | no | Configuration for the form fields who are dependent from other form fields. The field options are set via an API call made using a RESTAction which sould be defined below. The RESTActions shuold contain a `status` field, which is an array of object with the `{ label, value }` format.  | array |
| dependencies[].dependsOn | yes | the field on which this field depends on | object |
| dependencies[].dependsOn.name | yes | the name of the field on which this field depends on | string |
| dependencies[].extra | yes | parameter to be added to the RESTAction call | object |
| dependencies[].extra.key | yes | the key of the additional parameter | string |
| dependencies[].name | yes | the name of the autocomplete field | string |
| dependencies[].resourceRefId | yes | the identifier of the RESTAction that should be called to retrieve dependency data | string |
| dependencies[].closed | no | true: only a listed value is accepted (a select); false: the list suggests and typed text is kept. Default true (the previous frontend rendered dependent fields as a select) | boolean |
| dependencies[].fallback | no | `manual`: a closed field whose options cannot be loaded (the RESTAction fails, or answers an empty list) takes a typed value instead of blocking the form | `manual` |
| disabled | no | antd Form disabled (disables all fields) | boolean |
| displayingDependencies | no | Configuration for the form fields whose displaying is dependent from other form fields. | array |
| displayingDependencies[].name | yes | the name of the field | string |
| displayingDependencies[].dependsOn | yes | the field on which this field depends on | object |
| displayingDependencies[].dependsOn.name | yes | the name of the field on which this field depends on | string |
| displayingDependencies[].dependsOn.conditionType | yes | `notEmpty` (default) indicates that the current field is displayed if the dependency field has a non-empty value. `value` indicates that the current field is displayed only when the dependency field matches a specific value. | `notEmpty` \| `value` |
| displayingDependencies[].dependsOn.value | no | Expected value used when `type = value`. | object |
| displayingDependencies[].dependsOn.value.type | yes | Expected dependency value type. | `string` \| `integer` \| `boolean` \| `array` \| `option` \| `null` |
| displayingDependencies[].dependsOn.value.stringValue | no | Value if type = string | string |
| displayingDependencies[].dependsOn.value.integerValue | no | Value if type = integer | integer |
| displayingDependencies[].dependsOn.value.booleanValue | no | Value if type = boolean | boolean |
| displayingDependencies[].dependsOn.value.arrayValue | no | Value if type = array | array |
| displayingDependencies[].dependsOn.value.optionValue | no | Value if type = option: includes a single value or a { label, value } object | object |
| displayingDependencies[].dependsOn.value.optionValue.label | no | Label of the option | string |
| displayingDependencies[].dependsOn.value.optionValue.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| displayingDependencies[].dependsOn.value.optionValue.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| displayingDependencies[].dependsOn.value.optionValue.value | yes | Value of the option. A number or a boolean is compared with type integer or boolean. | string |
| draftActionId | no | optional id of an action fired by a 'Save draft' button that captures the CURRENT field values WITHOUT running form validation (so an incomplete form can be persisted). Pair with buttonConfig.draft to show the button. | string |
| fieldChecks | no | fields checked against a same-origin endpoint as they are typed: after typing pauses and on blur, the field's value (with `bodyExtras`) is POSTed as JSON and the answer becomes the field's validation status and message. A newer value aborts the check in flight; an answer for an old value is never applied. An empty value, or one failing the field's own rules, is not checked. While a check runs the field shows antd's validating spinner, and a submit waits for that answer | array |
| fieldChecks[].name | yes | the dotted path of the field to check (a text-like field: not a boolean, object or list) | string |
| fieldChecks[].path | yes | the same-origin path to POST JSON to. Sent through the page transport's allow-listed post: the path must be under one of the installation's PUBLIC_POST_PATHS, and no credential is ever sent (public page or signed in). Any other path is refused unsent | string |
| fieldChecks[].bodyKey | no | the body key the value is sent under; the last segment of `name` when absent | string |
| fieldChecks[].bodyExtras | no | body key → the name of one of the page's fragment extras (the keys its root declares in `krateo.io/fragment-keys`), e.g. `{ submission: s, token: t }`: those values are sent in the request BODY, never in a URL, and never enter the form. A key the page was not opened with is left out | object |
| fieldChecks[].debounceMs | no | how long typing must pause before the check is sent, in milliseconds; 500 when absent. Blur sends it at once | integer |
| fieldChecks[].timeoutMs | no | the client timeout in milliseconds; 10000 when absent. A timeout is `otherwise`. Leave room for an endpoint that holds its answer | integer |
| fieldChecks[].answers | no | what each answer means for the field, tried in order (first match wins) | array |
| fieldChecks[].answers[].when | no | which answers this entry is for. Every condition given must hold; one left out matches anything. Entries are tried in order and the first match wins. An entry with no `when` matches every answer (entries after it are never reached). A request that got no answer (a network error, the client timeout) matches no entry: it is `otherwise` | object |
| fieldChecks[].answers[].when.status | no | HTTP statuses, e.g. [429] | array |
| fieldChecks[].answers[].when.bodyField | no | a dotted path into the JSON response body, e.g. `status`; the entry matches only when that field is a string listed in `equals` | string |
| fieldChecks[].answers[].when.equals | no | the values `bodyField` may hold for this entry to match | array |
| fieldChecks[].answers[].validateStatus | no | the field's validation status for this answer (`warning` when absent). `error` blocks submitting, `warning` does not; `success` shows `message` as the field's help | `success` \| `warning` \| `error` |
| fieldChecks[].answers[].message | no | the message under the field; may name `{value}` (the checked value), `{body.<dotted>}` and `{retryAfter}` | string |
| fieldChecks[].answers[].messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| fieldChecks[].answers[].messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| fieldChecks[].answers[].retryAfterMessage | no | the message instead of `message` when the answer carries a Retry-After of a positive number of seconds; `{retryAfter}` is that wait ("30 seconds", or whole minutes above 60: "2 minutes"), stated once, with no countdown | string |
| fieldChecks[].answers[].retryAfterMessageParams | no | the values for the placeholders of the message `retryAfterMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `retryAfterMessageKey`; if the message needs a value that is not here, `retryAfterMessage` is shown. | object |
| fieldChecks[].answers[].retryAfterMessageKey | no | the i18n message key for `retryAfterMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `retryAfterMessage` is shown, so keep writing it. | string |
| fieldChecks[].answers[].ruleFrom | no | a dotted path into the response body naming a rule, e.g. `rule`; its `ruleMessages` entry replaces `message` | string |
| fieldChecks[].answers[].ruleMessages | no | rule → message, for `ruleFrom` | object |
| fieldChecks[].answers[].result | no | an antd Result that REPLACES the form (and its buttons). Its strings may name `{body.<dotted>}` (a value from the response, e.g. `{body.username}`), `{value}` (a checked field's value) and `{retryAfter}`; they are plain text, never markup | object |
| fieldChecks[].answers[].result.status | yes | antd Result `status` | `success` \| `info` \| `warning` \| `error` |
| fieldChecks[].answers[].result.title | yes | antd Result `title` | string |
| fieldChecks[].answers[].result.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| fieldChecks[].answers[].result.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| fieldChecks[].answers[].result.subtitle | no | antd Result `subTitle` | string |
| fieldChecks[].answers[].result.subtitleParams | no | the values for the placeholders of the message `subtitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `subtitleKey`; if the message needs a value that is not here, `subtitle` is shown. | object |
| fieldChecks[].answers[].result.subtitleKey | no | the i18n message key for `subtitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `subtitle` is shown, so keep writing it. | string |
| fieldChecks[].answers[].result.icon | no | an icon name, as buttonConfig takes them (e.g. `fa-envelope`), in place of the status icon | string |
| fieldChecks[].answers[].result.extra | no | the Result's actions, in order | array |
| fieldChecks[].answers[].result.extra[].kind | yes | `button`: an antd primary Button; `link`: a plain link, after `text`; `reopen`: a button that brings the form back with the values the person entered kept (e.g. "Use a different email"), taking no `href` | `button` \| `link` \| `reopen` |
| fieldChecks[].answers[].result.extra[].label | yes | the button's or the link's text | string |
| fieldChecks[].answers[].result.extra[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| fieldChecks[].answers[].result.extra[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| fieldChecks[].answers[].result.extra[].href | no | an http(s) or mailto URL, or a path on the portal (`/…`, opened inside the app), with no whitespace or control characters; any other drops this action | string |
| fieldChecks[].answers[].result.extra[].text | no | plain text before a `link`, e.g. `Already have an account?` | string |
| fieldChecks[].answers[].result.extra[].textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| fieldChecks[].answers[].result.extra[].textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| fieldChecks[].answers[].result.items | no | widgets drawn INSIDE this Result, under its text and above its actions, by `resourceRefId` among the Form's `resourcesRefs` (the way a Card's `items` name its children): a follow-up that belongs to this outcome and no other, e.g. a "get a new link" form inside an expired-link Result. Which Result shows is already decided by the response (or the check, or the missing extras) that carries it, so the children appear only with it. A child that is a Form posts its own submit. A reference no `resourcesRefs` entry resolves is shown as a missing part, as in every container; one the caller may not read draws nothing. Absent: the Result is what it always was | array |
| fieldChecks[].answers[].result.items[].resourceRefId | yes | the id of the `resourcesRefs` entry for the widget to draw | string |
| fieldChecks[].otherwise | no | the answer for anything no entry matched, a network error and the timeout; when absent, a warning "We couldn't check this right now." | object |
| fieldChecks[].otherwise.when | no | which answers this entry is for. Every condition given must hold; one left out matches anything. Entries are tried in order and the first match wins. An entry with no `when` matches every answer (entries after it are never reached). A request that got no answer (a network error, the client timeout) matches no entry: it is `otherwise` | object |
| fieldChecks[].otherwise.when.status | no | HTTP statuses, e.g. [429] | array |
| fieldChecks[].otherwise.when.bodyField | no | a dotted path into the JSON response body, e.g. `status`; the entry matches only when that field is a string listed in `equals` | string |
| fieldChecks[].otherwise.when.equals | no | the values `bodyField` may hold for this entry to match | array |
| fieldChecks[].otherwise.validateStatus | no | the field's validation status for this answer (`warning` when absent). `error` blocks submitting, `warning` does not; `success` shows `message` as the field's help | `success` \| `warning` \| `error` |
| fieldChecks[].otherwise.message | no | the message under the field; may name `{value}` (the checked value), `{body.<dotted>}` and `{retryAfter}` | string |
| fieldChecks[].otherwise.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| fieldChecks[].otherwise.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| fieldChecks[].otherwise.retryAfterMessage | no | the message instead of `message` when the answer carries a Retry-After of a positive number of seconds; `{retryAfter}` is that wait ("30 seconds", or whole minutes above 60: "2 minutes"), stated once, with no countdown | string |
| fieldChecks[].otherwise.retryAfterMessageParams | no | the values for the placeholders of the message `retryAfterMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `retryAfterMessageKey`; if the message needs a value that is not here, `retryAfterMessage` is shown. | object |
| fieldChecks[].otherwise.retryAfterMessageKey | no | the i18n message key for `retryAfterMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `retryAfterMessage` is shown, so keep writing it. | string |
| fieldChecks[].otherwise.ruleFrom | no | a dotted path into the response body naming a rule, e.g. `rule`; its `ruleMessages` entry replaces `message` | string |
| fieldChecks[].otherwise.ruleMessages | no | rule → message, for `ruleFrom` | object |
| fieldChecks[].otherwise.result | no | an antd Result that REPLACES the form (and its buttons). Its strings may name `{body.<dotted>}` (a value from the response, e.g. `{body.username}`), `{value}` (a checked field's value) and `{retryAfter}`; they are plain text, never markup | object |
| fieldChecks[].otherwise.result.status | yes | antd Result `status` | `success` \| `info` \| `warning` \| `error` |
| fieldChecks[].otherwise.result.title | yes | antd Result `title` | string |
| fieldChecks[].otherwise.result.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| fieldChecks[].otherwise.result.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| fieldChecks[].otherwise.result.subtitle | no | antd Result `subTitle` | string |
| fieldChecks[].otherwise.result.subtitleParams | no | the values for the placeholders of the message `subtitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `subtitleKey`; if the message needs a value that is not here, `subtitle` is shown. | object |
| fieldChecks[].otherwise.result.subtitleKey | no | the i18n message key for `subtitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `subtitle` is shown, so keep writing it. | string |
| fieldChecks[].otherwise.result.icon | no | an icon name, as buttonConfig takes them (e.g. `fa-envelope`), in place of the status icon | string |
| fieldChecks[].otherwise.result.extra | no | the Result's actions, in order | array |
| fieldChecks[].otherwise.result.extra[].kind | yes | `button`: an antd primary Button; `link`: a plain link, after `text`; `reopen`: a button that brings the form back with the values the person entered kept (e.g. "Use a different email"), taking no `href` | `button` \| `link` \| `reopen` |
| fieldChecks[].otherwise.result.extra[].label | yes | the button's or the link's text | string |
| fieldChecks[].otherwise.result.extra[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| fieldChecks[].otherwise.result.extra[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| fieldChecks[].otherwise.result.extra[].href | no | an http(s) or mailto URL, or a path on the portal (`/…`, opened inside the app), with no whitespace or control characters; any other drops this action | string |
| fieldChecks[].otherwise.result.extra[].text | no | plain text before a `link`, e.g. `Already have an account?` | string |
| fieldChecks[].otherwise.result.extra[].textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| fieldChecks[].otherwise.result.extra[].textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| fieldChecks[].otherwise.result.items | no | widgets drawn INSIDE this Result, under its text and above its actions, by `resourceRefId` among the Form's `resourcesRefs` (the way a Card's `items` name its children): a follow-up that belongs to this outcome and no other, e.g. a "get a new link" form inside an expired-link Result. Which Result shows is already decided by the response (or the check, or the missing extras) that carries it, so the children appear only with it. A child that is a Form posts its own submit. A reference no `resourcesRefs` entry resolves is shown as a missing part, as in every container; one the caller may not read draws nothing. Absent: the Result is what it always was | array |
| fieldChecks[].otherwise.result.items[].resourceRefId | yes | the id of the `resourcesRefs` entry for the widget to draw | string |
| fieldHelp | no | help text shown UNDER a field's input (antd Form.Item `extra`), where it stays in view while a validation message shows above it. Plain text | array |
| fieldHelp[].name | yes | the dotted path of a field (not an object or a list) | string |
| fieldHelp[].text | yes | the help text | string |
| fieldHelp[].textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| fieldHelp[].textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| fieldInputs | no | a field's input: its placeholder, its HTML input type, its autocomplete token, and whether the browser spell-checks and capitalises it. `placeholder` applies to a text Input, a TextArea and a Select (in place of "Select…"); `type` to a text Input; `autoComplete`, `spellCheck` and `autoCapitalize` to a text Input and a TextArea. An entry naming a group, a list, a boolean or a number is ignored, and so is a secret field's, except for `generate` and `confirm`, which apply to a secret field only | array |
| fieldInputs[].autoCapitalize | no | the input's `autocapitalize` attribute: how a phone's keyboard capitalises what is typed. `none` for a username or a code | `none` \| `sentences` \| `words` \| `characters` |
| fieldInputs[].autoComplete | no | the input's `autocomplete` attribute: one autofill field name of the HTML standard (https://html.spec.whatwg.org/multipage/form-control-infrastructure.html#autofill), or `on` / `off`. Credential and payment tokens are not offered: a secret field has its own | `off` \| `on` \| `name` \| `honorific-prefix` \| `given-name` \| `additional-name` \| `family-name` \| `honorific-suffix` \| `nickname` \| `username` \| `organization-title` \| `organization` \| `street-address` \| `address-line1` \| `address-line2` \| `address-line3` \| `address-level4` \| `address-level3` \| `address-level2` \| `address-level1` \| `country` \| `country-name` \| `postal-code` \| `language` \| `bday` \| `bday-day` \| `bday-month` \| `bday-year` \| `sex` \| `url` \| `photo` \| `email` \| `impp` \| `tel` \| `tel-country-code` \| `tel-national` \| `tel-area-code` \| `tel-local` \| `tel-extension` |
| fieldInputs[].name | yes | the dotted path of a field | string |
| fieldInputs[].placeholder | no | the text the empty control shows | string |
| fieldInputs[].placeholderParams | no | the values for the placeholders of the message `placeholderKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `placeholderKey`; if the message needs a value that is not here, `placeholder` is shown. | object |
| fieldInputs[].placeholderKey | no | the i18n message key for `placeholder`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `placeholder` is shown, so keep writing it. | string |
| fieldInputs[].generate | no | for a password field (a secret: `format: password` or `writeOnly`) only: a Generate button beside the field fills it with a random 20-character password (no characters that are easily misread) from the browser's crypto source and shows it, so it can be read out before it is hidden again. The password stays a secret of the form. Ignored for any other field | boolean |
| fieldInputs[].confirm | no | for a password field (a secret: `format: password` or `writeOnly`) only: a second field, "Confirm password", under the first. The two must match before the form submits; what is typed in the second is never a value of the form, so it is not submitted, saved in a draft or shown in the review. A generated password fills both. Ignored for any other field | boolean |
| fieldInputs[].spellCheck | no | the input's `spellcheck` attribute. `false` for a username, a code or a name the browser would mark as misspelt | boolean |
| fieldInputs[].type | no | the text Input's HTML type: the keyboard a phone shows and what the browser offers to fill. The form's own rules still validate the value: with a `type`, the form turns off the browser's constraint validation (`novalidate`), so its errors show under the field like every other | `text` \| `email` \| `tel` \| `url` |
| fieldLayout | no | rows that override how the form pairs its fields. Short sibling fields (a string, a number, a boolean or a short list of options, with a brief title and description) share a row automatically, two to a row, name beside namespace and CPU beside memory; a text area, a list, a map and an object always take the full width. Each entry is one row: `fields` lists dotted paths, two or three fields to put side by side, or one to keep alone on a full-width row. A row sits where its first field stands in the schema and brings its other fields to it; a field belongs to the first entry that names it; the fields of a row must be siblings in the same required or optional part of their object. A name that is no field is ignored. Without `fieldLayout` the automatic pairing applies | array |
| fieldLayout[].fields | yes | the dotted paths of the fields on this row, in the order they are shown: one for a full-width row, two or three to pair them | array |
| footerNotice | no | a line of secondary text under the action bar, outside the pinned strip: what the buttons will do or what happens after (e.g. "We never share your email."). Plain text. Absent: nothing under the buttons | string |
| footerNoticeKey | no | the i18n message key for `footerNotice`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `footerNotice` is shown, so keep writing it. | string |
| footerNoticeParams | no | the values for the placeholders of the message `footerNoticeKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `footerNoticeKey`; if the message needs a value that is not here, `footerNotice` is shown. | object |
| hasFeedback | no | which fields of a schema form show antd's validation feedback icons. Absent: required fields. `rules`: every field with a validation rule, required or optional (an optional field shows the success icon only once it holds a value). `none`: no field, a `fieldChecks` field included | `rules` \| `none` |
| initialValues | no | optional object with initial values for form fields. Keys should match form field names (supports nested objects). These values override schema defaults. | object |
| items | no | resourceRefIds of form-control widgets (Input, Select, Switch, …) to compose inside the Form. Composable mode — an alternative to the schema/stringSchema generator. | array |
| items[].resourceRefId | yes | the identifier of the form-control widget to render | string |
| layout | no | antd Form layout | `horizontal` \| `vertical` \| `inline` |
| notice | no | a message shown above the fields of a schema form (e.g. the blueprint formdef's note that the form was built from the CRD) | string |
| noticeParams | no | the values for the placeholders of the message `noticeKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `noticeKey`; if the message needs a value that is not here, `notice` is shown. | object |
| noticeKey | no | the i18n message key for `notice`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `notice` is shown, so keep writing it. | string |
| noticeVariant | no | how `notice` is drawn: `alert` (absent), an info Alert; `text`, a line of secondary text. Either goes with the form when a Result replaces it | `alert` \| `text` |
| notices | no | notices shown above the fields of a schema form, after `notice`: each an Alert with a title, optional paragraphs, and optional details text in a collapsed Details section (e.g. the blueprint form's note that its inputs were inferred from the chart's default values, with the provider's condition message as the details) | array |
| notices[].description | no | paragraphs under the title, in order | array |
| notices[].paragraphs | no | paragraphs under the title, after `description`'s, each translatable (`description` is a list of plain strings, which cannot carry a catalog key): use this where the notice is shown in more than one language | array |
| notices[].paragraphs[].text | yes | the paragraph | string |
| notices[].paragraphs[].textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| notices[].paragraphs[].textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| notices[].code | no | a command or snippet the notice asks the person to run, shown verbatim in a monospace block with a Copy button, under the paragraphs. Never translated: it is what is typed | string |
| notices[].checklist | no | steps the notice lists, in order, each marked done or still to do (the mark is also said to a screen reader), under the paragraphs | array |
| notices[].checklist[].text | yes | the step | string |
| notices[].checklist[].textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| notices[].checklist[].textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| notices[].checklist[].done | no | the step is done (a check mark); absent or false, it is still to do (an empty circle) | boolean |
| notices[].details | no | text shown verbatim, in monospace, when the reader opens Details (e.g. a controller's condition message) | string |
| notices[].detailsParams | no | the values for the placeholders of the message `detailsKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `detailsKey`; if the message needs a value that is not here, `details` is shown. | object |
| notices[].detailsKey | no | the i18n message key for `details`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `details` is shown, so keep writing it. | string |
| notices[].title | yes | the notice's one-line title | string |
| notices[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| notices[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| notices[].type | no | the notice's tone: `info` (absent), or `warning` for something that will stop the person (e.g. a value the blueprint's served version refuses) | `info` \| `warning` |
| objectFields | no | configuration for object fields in the form | array |
| objectFields[].path | yes | the path of the object field | string |
| objectFields[].displayField | yes | the field to display in the objects list | string |
| objectFields[].reorderable | no | draws Move up and Move down on each row, and opens every row, so the order of the list is the person's to set and they can see it. The rows come out of the form in the order shown. | boolean |
| objectFields[].fixedRows | no | the list has exactly the rows it started with: no Add and no Remove. For a list whose rows are known to the page (the sections of a dashboard) and are only to be set, not made or deleted. | boolean |
| objectFields[].hiddenFields | no | names of fields of each row that go with the row but are not drawn: its identifier, or the field `displayField` already shows as the row's title. Their values are submitted as they were loaded. | array |
| preview | no | a sentence under the fields that restates what the person is building, re-said as they type: an ICU message (select and plural included) whose arguments are the form's own field names. A nested field `spec.threshold` is the argument `spec_threshold`; only text, numbers and booleans are said. A text that is a duration (`5m`, `1h30m`, `2d`) also gives `<field>_duration`, the same in words in the viewer's language ("5 minutes", "5 minuti"). A value not yet filled reads as "…", never "undefined". It is plain text: markup in the message gives no sentence and markup in a value is shown as typed. Absent: no sentence. | object |
| preview.sentence | no | the message, in English: the sentence shown when the catalog has no entry for `catalogKey`, and the only one when there is no `catalogKey`. ICU, e.g. `Fires when {service} has more than {threshold, plural, one {# error} other {# errors}}` | string |
| preview.catalogKey | no | the i18n message key holding the same ICU message in every language, as `<area>.<widget>.<field>`. The viewer's language is used, else English, else `sentence`. The Form fills it with its values as they change, so it takes no `*Params` | string |
| preview.whenComplete | no | keep the sentence away until every field it uses has a value, instead of showing it with "…" in place of each empty one. Absent or false: the sentence shows from the start, with "…" for what is not typed yet | boolean |
| optionLabels | no | the words a closed choice shows for its values, while what is posted stays the raw value: a string field whose schema has an `enum` (and no `oneOf` of its own) shows each value's label in the viewer's language. A value with no entry shows itself; an entry for a value the `enum` does not list is ignored; an entry naming another kind of field is skipped. The field may also be an array whose `items` carry the `enum` (a multi-select): the items are labelled the same way. Typically for a value the portal injects (a target named `hub` that reads "This platform (hub)") | array |
| optionLabels[].name | yes | the dotted path of the field | string |
| optionLabels[].options | yes |  | array |
| optionLabels[].options[].value | yes | the value, exactly as the `enum` lists it | string |
| optionLabels[].options[].label | yes | what the person reads for that value | string |
| optionLabels[].options[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| optionLabels[].options[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| optionLabels[].options[].description | no | what choosing it means, under the label where the control has room for it (radio cards) | string |
| optionLabels[].options[].descriptionKey | no | the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it. | string |
| optionLabels[].options[].descriptionParams | no | the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown. | object |
| optionLabels[].options[].disabled | no | true lists the option but makes it impossible to choose (a plan the person's quota does not allow): its radio card or its row in the Select's list is greyed and cannot be picked or typed into. Say why with `disabledReason`. Absent or false: the option can be chosen. A value already in the field stays until changed | boolean |
| optionLabels[].options[].disabledReason | no | with `disabled`: why the option cannot be chosen, written under its name on its card or in the Select's list ("Needs the premium tier"), so a greyed option is never left unexplained | string |
| optionLabels[].options[].disabledReasonKey | no | the i18n message key for `disabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `disabledReason` is shown, so keep writing it. | string |
| optionLabels[].options[].disabledReasonParams | no | the values for the placeholders of the message `disabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `disabledReasonKey`; if the message needs a value that is not here, `disabledReason` is shown. | object |
| optionLabels[].options[].warning | no | what choosing it puts at risk, in the warning colour: on its card where the choice is radio cards, under the field while it is the chosen option in a Select | string |
| optionLabels[].options[].warningKey | no | the i18n message key for `warning`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `warning` is shown, so keep writing it. | string |
| optionLabels[].options[].warningParams | no | the values for the placeholders of the message `warningKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `warningKey`; if the message needs a value that is not here, `warning` is shown. | object |
| propertiesToHide | no | top-level schema property names to omit from the schema-driven form | array |
| requiredMark | no | antd Form requiredMark. `optional`: required fields carry no mark and every other field reads "(optional)"; in a schema form the optional fields then render in place, in schema order, instead of in the "Advanced" collapse. Absent: required fields are marked with an asterisk. `hidden`: no field carries a mark, required or not (antd `requiredMark={false}`) | `optional` \| `hidden` |
| reviewBeforeSubmit | no | when true (inline render only), the primary button validates and reveals an in-place read-only Review of the entered values before the real submit — the form stays mounted so 'Back to edit' preserves every value. Pair with buttonConfig.review / buttonConfig.reviewBack for custom labels. | boolean |
| schema | no | JSON schema (e.g. a blueprint CRD's openAPIV3Schema spec) rendered as form fields — the schema-driven alternative to `items`. Usually populated server-side via a widgetDataTemplate jq expression that extracts the spec schema. Note: a schema sourced from a CRD's openAPIV3Schema has its `properties` map serialized alphabetically (order lost); use `stringSchema` to preserve the source values.schema.json authoring order. | object |
| size | no | antd Form size | `small` \| `middle` \| `large` |
| stringSchema | no | Same JSON schema as `schema`, but as a raw JSON STRING. Preferred over `schema` when present: the client JSON.parses it, preserving key insertion order, so fields render in the source values.schema.json order rather than the alphabetized order a CRD-sourced object schema yields. Typically populated server-side from the blueprint's per-version jsonschema ConfigMap (which keeps authoring order). Falls back to `schema` when absent or not valid JSON. | string |
| submitActionId | no | the id of the action to be called when the form is submitted. A Form submits EITHER through `actions` + `submitActionId` OR through `submitPost`; with neither or both it renders an error | string |
| secondaryActions | no | further action buttons drawn in the action bar beside the primary button, each running one of `actions` with the form's CURRENT values (the same values and the same validation as the submit: a button whose form is invalid shows the errors and sends nothing). The form stays open and keeps its values; the action's `onSuccessSetExtras` / `onErrorSetExtras` hand the answer to other widgets on the page. Use it for a check that must see what was typed, such as "Test connection" before Save. While one runs, the form's buttons are loading. An `actionId` that names no action is left out | array |
| secondaryActions[].actionId | yes | the id of the action (in `actions`) this button runs | string |
| secondaryActions[].label | no | the button's text | string |
| secondaryActions[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| secondaryActions[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| secondaryActions[].icon | no | icon name for the button | string |
| clearExtrasOnEdit | no | page extras (set by an action's `onSuccessSetExtras` / `onErrorSetExtras`) to clear as soon as any value of this form changes, so an answer about what was typed does not outlive it: a passed "Test connection" stops enabling Save once the address is edited. Cleared keys read as absent in the other widgets' next read | array |
| submitActionSelector | no | optional field-conditional submit routing: when present, the submit action is chosen at submit time from the value of the named field. Routes one form to different create targets (e.g. a 'target cluster' select where 'local' posts the blueprint instance and a remote spoke posts a RemoteInstall). Falls back to `default` (or `submitActionId`) when the field value has no mapping. | object |
| submitActionSelector.field | yes | form field whose current value selects the submit action | string |
| submitActionSelector.map | yes | map of field-value → action id | object |
| submitActionSelector.default | no | action id used when the field value is not present in `map` | string |
| submitDisabled | no | when true, the primary (submit) button is disabled. The fields, Cancel and the other buttons keep their own state (`disabled` disables the fields only). Use it with `notice`/`notices` when the form must say why it cannot be submitted, e.g. the caller may create the object in no namespace. While it is true a `typedConfirmation` is not asked (nothing typed could unblock the button); it is asked again, with nothing typed, as soon as the submit is allowed. (`submitDisabledWhenPristine` is different: editing unblocks it, so the confirmation stays.) Templatable through widgetDataTemplate. Absent or false: the button behaves as before. | boolean |
| unsavedChangesBar | no | when true, the form's action bar is a bar that appears, pinned to the bottom of the window, once a value differs from what the form opened with: it says how many values changed and which, with Discard (puts every value back) and Save (the primary button, labelled by buttonConfig.primary.label; buttonConfig.secondary.label labels Discard). With no change it is not shown. Not used inside a drawer, whose footer already counts changes. Absent or false: the action bar behaves as before. | boolean |
| submitCooldown | no | after a submit the server accepts, the primary button stays disabled for `seconds`, and the action bar says how long is left ("You can send again in 28 seconds."). A refusal with status 429 and a Retry-After header starts the same wait for the seconds it asks, whatever `seconds` says. Client-side only: reloading the page ends it. `seconds` is a number a CR can fill through widgetDataTemplate, so it can come from data (an intake's resend interval). Absent: no cooldown. | object |
| submitCooldown.seconds | no | how long the button rests after an accepted submit, in seconds. Absent: only a server-asked wait (429 with Retry-After) rests it | integer |
| submitDisabledWhenPristine | no | when true, the primary (submit) button stays disabled until at least one field differs from its initial value (initialValues overlaid on schema defaults). Use for update forms where submitting an unchanged value is a no-op — e.g. a version picker pre-set to the currently-installed version. | boolean |
| typedConfirmation | no | a typed confirmation for a destructive submit. The form draws its own text input above the action bar, labelled `prompt` (e.g. "Type the cluster name to confirm"), says exactly what to type, and keeps the primary button (danger-styled) disabled until the input holds exactly `text` (compared as typed: case and spaces count). While the typed text is the start of `text` it says how many characters are left. What is typed is never a form value: it is not submitted, saved in a draft or shown in the review, and it is cleared after a submit. Use `text` through widgetDataTemplate to name the object being removed. While `submitDisabled` is true the input is not drawn (the button stays disabled and danger-styled); it is drawn again, empty, once the submit is allowed. Absent: the button behaves as before. | object |
| typedConfirmation.prompt | yes | the label of the confirmation input, e.g. "Type the cluster name to confirm" | string |
| typedConfirmation.promptParams | no | the values for the placeholders of the message `promptKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `promptKey`; if the message needs a value that is not here, `prompt` is shown. | object |
| typedConfirmation.promptKey | no | the i18n message key for `prompt`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `prompt` is shown, so keep writing it. | string |
| typedConfirmation.text | yes | exactly what must be typed, e.g. the name of the cluster being retired | string |
| typedConfirmation.when | no | makes the confirmation ask only for some choices: it applies while the form's `field` holds `equals` (compared as text), e.g. only when the Group chosen is Administrator. While it does not apply the primary button is not danger-styled, no text is asked and nothing blocks the submit. Absent: it always applies | object |
| typedConfirmation.when.field | yes | the name of the form field to read | string |
| typedConfirmation.when.equals | yes | the value of that field for which the confirmation applies | string |
| submitPost | no | submit by POSTing the form's values as JSON to an allow-listed same-origin path, instead of a snowplow write through `actions`/`submitActionId` (a Form has exactly one of the two). While it is in flight the form is disabled and the primary button loading. Each response is mapped to a `result` (replaces the form), `fieldErrors` or an inline `alert`; when an entry sets several, `result` wins, then `fieldErrors` | object |
| submitPost.path | yes | the same-origin path to POST JSON to. Sent through the page transport's allow-listed post: the path must be under one of the installation's PUBLIC_POST_PATHS, and no credential is ever sent (public page or signed in). Any other path is refused unsent | string |
| submitPost.bodyExtras | no | body key → the name of one of the page's fragment extras (the keys its root declares in `krateo.io/fragment-keys`), e.g. `{ submission: s, token: t }`: those values are sent in the request BODY, never in a URL, and never enter the form. A key the page was not opened with is left out | object |
| submitPost.requiresExtras | no | the page's fragment extras this form cannot work without, e.g. a confirmation link's `s` and `t`. When any key of `keys` is absent or empty, the `result` is shown instead of the form: the form never renders, its `fieldChecks` never fire and no request is sent. When all are present the form renders as usual. Use it when `bodyExtras` carries what the endpoint needs, so a page opened without them shows why instead of a form that can only fail | object |
| submitPost.requiresExtras.keys | yes | the names of fragment extras (the keys the page root declares in `krateo.io/fragment-keys`) that must all be present and non-empty | array |
| submitPost.requiresExtras.result | yes | an antd Result shown INSTEAD of the form when a key of `keys` is missing (see `requiresExtras`). It has no response to interpolate, so `{body.<dotted>}`, `{value}` and `{retryAfter}` are left as written. A `button` action works as in `responses[].result` | object |
| submitPost.requiresExtras.result.status | yes | antd Result `status` | `success` \| `info` \| `warning` \| `error` |
| submitPost.requiresExtras.result.title | yes | antd Result `title` | string |
| submitPost.requiresExtras.result.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| submitPost.requiresExtras.result.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| submitPost.requiresExtras.result.subtitle | no | antd Result `subTitle` | string |
| submitPost.requiresExtras.result.subtitleParams | no | the values for the placeholders of the message `subtitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `subtitleKey`; if the message needs a value that is not here, `subtitle` is shown. | object |
| submitPost.requiresExtras.result.subtitleKey | no | the i18n message key for `subtitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `subtitle` is shown, so keep writing it. | string |
| submitPost.requiresExtras.result.icon | no | an icon name, as buttonConfig takes them (e.g. `fa-envelope`), in place of the status icon | string |
| submitPost.requiresExtras.result.extra | no | the Result's actions, in order | array |
| submitPost.requiresExtras.result.extra[].kind | yes | `button`: an antd primary Button; `link`: a plain link, after `text`; `reopen`: a button that brings the form back with the values the person entered kept (e.g. "Use a different email"), taking no `href` | `button` \| `link` \| `reopen` |
| submitPost.requiresExtras.result.extra[].label | yes | the button's or the link's text | string |
| submitPost.requiresExtras.result.extra[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| submitPost.requiresExtras.result.extra[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| submitPost.requiresExtras.result.extra[].href | no | an http(s) or mailto URL, or a path on the portal (`/…`, opened inside the app), with no whitespace or control characters; any other drops this action | string |
| submitPost.requiresExtras.result.extra[].text | no | plain text before a `link`, e.g. `Already have an account?` | string |
| submitPost.requiresExtras.result.extra[].textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| submitPost.requiresExtras.result.extra[].textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| submitPost.requiresExtras.result.items | no | widgets drawn INSIDE this Result, under its text and above its actions, by `resourceRefId` among the Form's `resourcesRefs` (the way a Card's `items` name its children): a follow-up that belongs to this outcome and no other, e.g. a "get a new link" form inside an expired-link Result. Which Result shows is already decided by the response (or the check, or the missing extras) that carries it, so the children appear only with it. A child that is a Form posts its own submit. A reference no `resourcesRefs` entry resolves is shown as a missing part, as in every container; one the caller may not read draws nothing. Absent: the Result is what it always was | array |
| submitPost.requiresExtras.result.items[].resourceRefId | yes | the id of the `resourcesRefs` entry for the widget to draw | string |
| submitPost.timeoutMs | no | the client timeout in milliseconds; 10000 when absent. A timeout is `otherwise`. Leave room for an endpoint that holds its answer | integer |
| submitPost.responses | no | what each response means, tried in order (first match wins) | array |
| submitPost.responses[].when | no | which answers this entry is for. Every condition given must hold; one left out matches anything. Entries are tried in order and the first match wins. An entry with no `when` matches every answer (entries after it are never reached). A request that got no answer (a network error, the client timeout) matches no entry: it is `otherwise` | object |
| submitPost.responses[].when.status | no | HTTP statuses, e.g. [429] | array |
| submitPost.responses[].when.bodyField | no | a dotted path into the JSON response body, e.g. `status`; the entry matches only when that field is a string listed in `equals` | string |
| submitPost.responses[].when.equals | no | the values `bodyField` may hold for this entry to match | array |
| submitPost.responses[].result | no | an antd Result that REPLACES the form (and its buttons). Its strings may name `{body.<dotted>}` (a value from the response, e.g. `{body.username}`), `{value}` (a checked field's value) and `{retryAfter}`; they are plain text, never markup | object |
| submitPost.responses[].result.status | yes | antd Result `status` | `success` \| `info` \| `warning` \| `error` |
| submitPost.responses[].result.title | yes | antd Result `title` | string |
| submitPost.responses[].result.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| submitPost.responses[].result.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| submitPost.responses[].result.subtitle | no | antd Result `subTitle` | string |
| submitPost.responses[].result.subtitleParams | no | the values for the placeholders of the message `subtitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `subtitleKey`; if the message needs a value that is not here, `subtitle` is shown. | object |
| submitPost.responses[].result.subtitleKey | no | the i18n message key for `subtitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `subtitle` is shown, so keep writing it. | string |
| submitPost.responses[].result.icon | no | an icon name, as buttonConfig takes them (e.g. `fa-envelope`), in place of the status icon | string |
| submitPost.responses[].result.extra | no | the Result's actions, in order | array |
| submitPost.responses[].result.extra[].kind | yes | `button`: an antd primary Button; `link`: a plain link, after `text`; `reopen`: a button that brings the form back with the values the person entered kept (e.g. "Use a different email"), taking no `href` | `button` \| `link` \| `reopen` |
| submitPost.responses[].result.extra[].label | yes | the button's or the link's text | string |
| submitPost.responses[].result.extra[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| submitPost.responses[].result.extra[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| submitPost.responses[].result.extra[].href | no | an http(s) or mailto URL, or a path on the portal (`/…`, opened inside the app), with no whitespace or control characters; any other drops this action | string |
| submitPost.responses[].result.extra[].text | no | plain text before a `link`, e.g. `Already have an account?` | string |
| submitPost.responses[].result.extra[].textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| submitPost.responses[].result.extra[].textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| submitPost.responses[].result.items | no | widgets drawn INSIDE this Result, under its text and above its actions, by `resourceRefId` among the Form's `resourcesRefs` (the way a Card's `items` name its children): a follow-up that belongs to this outcome and no other, e.g. a "get a new link" form inside an expired-link Result. Which Result shows is already decided by the response (or the check, or the missing extras) that carries it, so the children appear only with it. A child that is a Form posts its own submit. A reference no `resourcesRefs` entry resolves is shown as a missing part, as in every container; one the caller may not read draws nothing. Absent: the Result is what it always was | array |
| submitPost.responses[].result.items[].resourceRefId | yes | the id of the `resourcesRefs` entry for the widget to draw | string |
| submitPost.responses[].fieldErrors | no | errors on the fields the response names. A field's message is `ruleMessages[<the body's ruleFrom>]`, else `fieldMessages[<field>]`, else `message`, else "Check this field.". Names the form does not have are ignored; if none is left, `message` shows as an error Alert | object |
| submitPost.responses[].fieldErrors.names | no | dotted field paths, always named | array |
| submitPost.responses[].fieldErrors.namesFrom | no | a dotted path into the response body holding an array of field names, e.g. `fields` | string |
| submitPost.responses[].fieldErrors.ruleFrom | no | a dotted path into the response body naming a rule, e.g. `rule` | string |
| submitPost.responses[].fieldErrors.ruleMessages | no | rule → message | object |
| submitPost.responses[].fieldErrors.fieldMessages | no | field (dotted path) → message | object |
| submitPost.responses[].fieldErrors.message | no | the message for a field with no other | string |
| submitPost.responses[].fieldErrors.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| submitPost.responses[].fieldErrors.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| submitPost.responses[].alert | no | an antd Alert directly above the form's buttons (not a toast); cleared when the next submit starts. Strings may name `{body.<dotted>}` and `{retryAfter}` | object |
| submitPost.responses[].alert.type | yes | antd Alert `type` | `warning` \| `error` \| `info` |
| submitPost.responses[].alert.title | yes | antd Alert `title` | string |
| submitPost.responses[].alert.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| submitPost.responses[].alert.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| submitPost.responses[].alert.description | no | antd Alert `description` | string |
| submitPost.responses[].alert.descriptionParams | no | the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown. | object |
| submitPost.responses[].alert.descriptionKey | no | the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it. | string |
| submitPost.responses[].alert.retryAfterDescription | no | the description instead of `description` when the response carries a Retry-After of a positive number of seconds; `{retryAfter}` is that wait ("30 seconds", or whole minutes above 60: "2 minutes"), stated once, with no countdown | string |
| submitPost.responses[].alert.retryAfterDescriptionParams | no | the values for the placeholders of the message `retryAfterDescriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `retryAfterDescriptionKey`; if the message needs a value that is not here, `retryAfterDescription` is shown. | object |
| submitPost.responses[].alert.retryAfterDescriptionKey | no | the i18n message key for `retryAfterDescription`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `retryAfterDescription` is shown, so keep writing it. | string |
| submitPost.otherwise | no | the outcome for anything no entry matched, a network error and the timeout; when absent, an error Alert "We couldn't send this form." | object |
| submitPost.otherwise.result | no | an antd Result that REPLACES the form (and its buttons). Its strings may name `{body.<dotted>}` (a value from the response, e.g. `{body.username}`), `{value}` (a checked field's value) and `{retryAfter}`; they are plain text, never markup | object |
| submitPost.otherwise.result.status | yes | antd Result `status` | `success` \| `info` \| `warning` \| `error` |
| submitPost.otherwise.result.title | yes | antd Result `title` | string |
| submitPost.otherwise.result.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| submitPost.otherwise.result.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| submitPost.otherwise.result.subtitle | no | antd Result `subTitle` | string |
| submitPost.otherwise.result.subtitleParams | no | the values for the placeholders of the message `subtitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `subtitleKey`; if the message needs a value that is not here, `subtitle` is shown. | object |
| submitPost.otherwise.result.subtitleKey | no | the i18n message key for `subtitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `subtitle` is shown, so keep writing it. | string |
| submitPost.otherwise.result.icon | no | an icon name, as buttonConfig takes them (e.g. `fa-envelope`), in place of the status icon | string |
| submitPost.otherwise.result.extra | no | the Result's actions, in order | array |
| submitPost.otherwise.result.extra[].kind | yes | `button`: an antd primary Button; `link`: a plain link, after `text`; `reopen`: a button that brings the form back with the values the person entered kept (e.g. "Use a different email"), taking no `href` | `button` \| `link` \| `reopen` |
| submitPost.otherwise.result.extra[].label | yes | the button's or the link's text | string |
| submitPost.otherwise.result.extra[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| submitPost.otherwise.result.extra[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| submitPost.otherwise.result.extra[].href | no | an http(s) or mailto URL, or a path on the portal (`/…`, opened inside the app), with no whitespace or control characters; any other drops this action | string |
| submitPost.otherwise.result.extra[].text | no | plain text before a `link`, e.g. `Already have an account?` | string |
| submitPost.otherwise.result.extra[].textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| submitPost.otherwise.result.extra[].textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| submitPost.otherwise.result.items | no | widgets drawn INSIDE this Result, under its text and above its actions, by `resourceRefId` among the Form's `resourcesRefs` (the way a Card's `items` name its children): a follow-up that belongs to this outcome and no other, e.g. a "get a new link" form inside an expired-link Result. Which Result shows is already decided by the response (or the check, or the missing extras) that carries it, so the children appear only with it. A child that is a Form posts its own submit. A reference no `resourcesRefs` entry resolves is shown as a missing part, as in every container; one the caller may not read draws nothing. Absent: the Result is what it always was | array |
| submitPost.otherwise.result.items[].resourceRefId | yes | the id of the `resourcesRefs` entry for the widget to draw | string |
| submitPost.otherwise.fieldErrors | no | errors on the fields the response names. A field's message is `ruleMessages[<the body's ruleFrom>]`, else `fieldMessages[<field>]`, else `message`, else "Check this field.". Names the form does not have are ignored; if none is left, `message` shows as an error Alert | object |
| submitPost.otherwise.fieldErrors.names | no | dotted field paths, always named | array |
| submitPost.otherwise.fieldErrors.namesFrom | no | a dotted path into the response body holding an array of field names, e.g. `fields` | string |
| submitPost.otherwise.fieldErrors.ruleFrom | no | a dotted path into the response body naming a rule, e.g. `rule` | string |
| submitPost.otherwise.fieldErrors.ruleMessages | no | rule → message | object |
| submitPost.otherwise.fieldErrors.fieldMessages | no | field (dotted path) → message | object |
| submitPost.otherwise.fieldErrors.message | no | the message for a field with no other | string |
| submitPost.otherwise.fieldErrors.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| submitPost.otherwise.fieldErrors.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| submitPost.otherwise.alert | no | an antd Alert directly above the form's buttons (not a toast); cleared when the next submit starts. Strings may name `{body.<dotted>}` and `{retryAfter}` | object |
| submitPost.otherwise.alert.type | yes | antd Alert `type` | `warning` \| `error` \| `info` |
| submitPost.otherwise.alert.title | yes | antd Alert `title` | string |
| submitPost.otherwise.alert.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| submitPost.otherwise.alert.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| submitPost.otherwise.alert.description | no | antd Alert `description` | string |
| submitPost.otherwise.alert.descriptionParams | no | the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown. | object |
| submitPost.otherwise.alert.descriptionKey | no | the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it. | string |
| submitPost.otherwise.alert.retryAfterDescription | no | the description instead of `description` when the response carries a Retry-After of a positive number of seconds; `{retryAfter}` is that wait ("30 seconds", or whole minutes above 60: "2 minutes"), stated once, with no countdown | string |
| submitPost.otherwise.alert.retryAfterDescriptionParams | no | the values for the placeholders of the message `retryAfterDescriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `retryAfterDescriptionKey`; if the message needs a value that is not here, `retryAfterDescription` is shown. | object |
| submitPost.otherwise.alert.retryAfterDescriptionKey | no | the i18n message key for `retryAfterDescription`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `retryAfterDescription` is shown, so keep writing it. | string |
| suggestions | no | a static, open catalogue for a field: the options are offered, and any typed value is kept | array |
| suggestions[].name | yes | the name of the field | string |
| suggestions[].options | yes | the catalogue, in the order it is shown | array |
| suggestions[].options[].value | yes | the value written into the field | string |
| suggestions[].options[].label | no | shown instead of the value | string |
| suggestions[].options[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| suggestions[].options[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| suggestions[].options[].description | no | a muted second line | string |
| suggestions[].options[].descriptionParams | no | the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown. | object |
| suggestions[].options[].descriptionKey | no | the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it. | string |
| suggestions[].options[].group | no | the heading the option is grouped under | string |
| suggestions[].options[].groupParams | no | the values for the placeholders of the message `groupKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `groupKey`; if the message needs a value that is not here, `group` is shown. | object |
| suggestions[].options[].groupKey | no | the i18n message key for `group`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `group` is shown, so keep writing it. | string |
| textareas | no | string fields drawn as a multi-line TextArea instead of a one-line Input. An entry naming a field that is not a string, or that has an `enum` or a `oneOf`, is ignored | array |
| textareas[].name | yes | the dotted path of a string field | string |
| textareas[].rows | no | the TextArea's height in rows; 3 when absent | integer |
| textareas[].fill | no | when true, the TextArea grows to take the height left in the form's container (a drawer's body), never shorter than `rows`; the form's other fields keep their size. Outside a container with a bounded height it is drawn `rows` high | boolean |
| title | no | a heading above the form's fields. It goes with the form when a `submitPost` or `fieldChecks` result replaces it, so a page's heading can live in the Form | string |
| titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| validationMessages | no | the messages a field's validation shows, in place of the generated ones. A checkbox has its own, in `checkboxes` | array |
| validationMessages[].name | yes | the dotted path of a field | string |
| validationMessages[].requiredMessage | no | shown when the field is required and left empty, in place of "<Label> is required" | string |
| validationMessages[].requiredMessageParams | no | the values for the placeholders of the message `requiredMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `requiredMessageKey`; if the message needs a value that is not here, `requiredMessage` is shown. | object |
| validationMessages[].requiredMessageKey | no | the i18n message key for `requiredMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `requiredMessage` is shown, so keep writing it. | string |


[Examples](../src/examples/widgets/Form/Form.example.yaml)


> For additional information about the `autocomplete` and `dependencies` properties configuration, please visit [this page](./autocomplete-and-dependencies.md).

      

> For additional information about the `initialValues` property configuration, please visit [this page](./form-values.md).

---

### Image

Image renders the antd Image component (a single image with optional preview/zoom and a fallback)

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| src | yes | the image source URL (antd Image `src`) | string |
| alt | no | alternative text (antd Image `alt`) | string |
| altParams | no | the values for the placeholders of the message `altKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `altKey`; if the message needs a value that is not here, `alt` is shown. | object |
| altKey | no | the i18n message key for `alt`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `alt` is shown, so keep writing it. | string |
| width | no | image width in px (number) or any CSS length (string) — antd Image `width` | integer | string |
| height | no | image height in px (number) or any CSS length (string) — antd Image `height` | integer | string |
| preview | no | whether clicking the image opens the zoom/preview overlay (antd Image `preview`); set false for decorative images such as logos | boolean |
| fallback | no | image src to show if `src` fails to load (antd Image `fallback`) | string |
| placeholder | no | show the default blurred placeholder while loading (antd Image `placeholder`) | boolean |
| rootClassName | no | class name on the image wrapper (antd Image `rootClassName`) | string |
| loading | no | native lazy/eager loading hint (antd Image `loading`) | `eager` \| `lazy` |
| crossOrigin | no | CORS setting for the request (native img `crossOrigin`) | `anonymous` \| `use-credentials` \| `` |
| decoding | no | image decoding hint (native img `decoding`) | `async` \| `auto` \| `sync` |
| referrerPolicy | no | referrer policy for the request (native img `referrerPolicy`) | `` \| `no-referrer` \| `no-referrer-when-downgrade` \| `origin` \| `origin-when-cross-origin` \| `same-origin` \| `strict-origin` \| `strict-origin-when-cross-origin` \| `unsafe-url` |
| sizes | no | responsive sizes hint (native img `sizes`) | string |
| srcSet | no | responsive source set (native img `srcSet`) | string |
| useMap | no | name of an image map (native img `useMap`) | string |
| draggable | no | whether the image is draggable (native img `draggable`) | boolean |
| title | no | native title tooltip (native img `title`) | string |
| titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |

---

### Input

Input is a form-control widget wrapping Ant Design Input. It renders inside a Form widget's context and binds its value by `name`.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| name | yes | form field key — antd Form.Item `name` (collected on submit) | string |
| label | no | antd Form.Item `label` | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| required | no | add a required validation rule to the field | boolean |
| generate | no | with `type: password`: a Generate button beside the field fills it with a random 20-character password (no characters that are easily misread) and shows it, so it can be read out before it is hidden again. The password is a secret of the Form as any password field is. Ignored for other types and for a search box (`queryParam`). Absent or false: the field is the plain masked input. | boolean |
| confirm | no | with `type: password`: a second field, "Confirm password", under the first. The two must match before the Form submits; what is typed in the second is never a value of the Form, so it is not submitted, drafted or shown in a review. A generated password fills both. Ignored for other types and for a search box (`queryParam`). Absent or false: no second field. | boolean |
| defaultValue | no | antd Form.Item `initialValue` | string |
| placeholder | no | antd Input `placeholder` | string |
| placeholderParams | no | the values for the placeholders of the message `placeholderKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `placeholderKey`; if the message needs a value that is not here, `placeholder` is shown. | object |
| placeholderKey | no | the i18n message key for `placeholder`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `placeholder` is shown, so keep writing it. | string |
| type | no | antd Input `type` | `text` \| `password` \| `email` \| `number` \| `tel` \| `url` |
| size | no | antd Input `size` | `small` \| `middle` \| `large` |
| disabled | no | antd Input `disabled` | boolean |
| allowClear | no | antd Input `allowClear` | boolean |
| maxLength | no | antd Input `maxLength` | integer |
| commitWhileTyping | no | with `queryParam`: commit the search while the person types, 300 ms after the last key, as well as on Enter and the search button (at once) and when the box is emptied (at once), to the same URL parameter, so a list filters live. A pause commits by replacing the history entry, so typing does not fill the Back button. Absent or false: the value is committed only on Enter or the search button, as before. | boolean |
| queryParam | no | when set, the Input is a STANDALONE URL-query-bound SEARCH box (antd Input.Search), NOT a Form control: submitting (Enter / search button) writes ?<queryParam>= into the URL → extras, so a data source can filter server-side in its RESTAction jq (e.g. `.q`). Clearing removes the param. | string |


[Examples](../src/examples/widgets/Input/Input.example.yaml)

---

### InputNumber

InputNumber is a form-control widget wrapping Ant Design InputNumber. It renders inside a Form widget's context and binds its value by `name`. (min/max/step are integers — controller-gen rejects floats.)

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| name | yes | form field key — antd Form.Item `name` | string |
| label | no | antd Form.Item `label` | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| required | no | add a required validation rule | boolean |
| defaultValue | no | antd Form.Item `initialValue` | integer |
| placeholder | no | antd InputNumber `placeholder` | string |
| placeholderParams | no | the values for the placeholders of the message `placeholderKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `placeholderKey`; if the message needs a value that is not here, `placeholder` is shown. | object |
| placeholderKey | no | the i18n message key for `placeholder`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `placeholder` is shown, so keep writing it. | string |
| min | no | antd InputNumber `min` | integer |
| max | no | antd InputNumber `max` | integer |
| step | no | antd InputNumber `step` | integer |
| size | no | antd InputNumber `size` | `small` \| `middle` \| `large` |
| disabled | no | antd InputNumber `disabled` | boolean |


[Examples](../src/examples/widgets/InputNumber/InputNumber.example.yaml)

---

### Layout

Layout wraps the Ant Design Layout component: optional Header, Sider, Content and Footer regions, each rendering a child widget. The Sider exposes antd's collapse/responsive props.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| hasSider | no | antd Layout `hasSider` — declares a Sider child so the flex direction is correct on first paint | boolean |
| header | no | resourceRefId of the widget rendered in antd Layout.Header | string |
| headerContext | no | resourceRefId of the widget rendered in the header's context slot: beside the shell chrome in the header (a tenant label and project switcher, for example), and at the top of the navigation drawer below the `md` breakpoint, where the header has no room. Only the app shell has a context slot; it is not the antd Layout.Header (that is `header`). Listing the widget in resourcesRefs puts it in the declared tree and has it read with the Layout's other children | string |
| content | no | resourceRefId of the widget rendered in antd Layout.Content | string |
| footer | no | resourceRefId of the widget rendered in antd Layout.Footer | string |
| effects | no | resourceRefIds of side-effect widgets (e.g. Theme) rendered invisibly: they set global state (CSS custom properties, etc.) and produce no UI. Use for app-wide concerns mounted once on the shell. | array |
| sider | no | antd Layout.Sider region | object |
| sider.resourceRefId | no | resourceRefId of the widget rendered inside the Sider | string |
| sider.header | no | resourceRefId of the widget rendered at the top of the Sider, above its content (a brand logo, for example). It shows while the Sider is expanded, and while it is collapsed too unless `collapsedHeader` is set | string |
| sider.collapsedHeader | no | resourceRefId of the widget rendered at the top of the Sider in place of `header` while the Sider is collapsed to its icon rail (a compact logo, for example). Unset, `header` shows in both states | string |
| sider.width | no | antd Sider `width` in px | integer |
| sider.collapsible | no | antd Sider `collapsible` (renders a collapse trigger) | boolean |
| sider.collapsedWidth | no | antd Sider `collapsedWidth` in px | integer |
| sider.breakpoint | no | antd Sider responsive `breakpoint`; auto-collapses below it, to `collapsedWidth`. When unset the Sider collapses below `lg`. Below `md` a Layout with a header shows the Sider's content in a drawer opened from a header button instead | `xs` \| `sm` \| `md` \| `lg` \| `xl` \| `xxl` |
| sider.theme | no | antd Sider `theme` | `light` \| `dark` |
| sider.defaultCollapsed | no | antd Sider `defaultCollapsed` | boolean |
| sider.reverseArrow | no | antd Sider `reverseArrow` | boolean |


[Examples](../src/examples/widgets/Layout/Layout.example.yaml)

---

### LineChart

LineChart wraps the @ant-design/charts Line component (AntV G2). It mirrors that library's data + field-mapping API: pass a flat `data` array and map fields to positions/color.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| data | yes | chart data records (G2 `data`) | array |
| xField | yes | field mapped to the x position (G2 `xField`) | string |
| yField | yes | field mapped to the y position (G2 `yField`) | string |
| colorField | no | field mapped to color / series (G2 `colorField`) | string |
| shapeField | no | line shape, e.g. 'smooth' or 'line' (G2 `shapeField`) | string |
| stack | no | stack the series (G2 `stack`) | boolean |
| area | no | render a gradient area fill under the line (G2 `area`); defaults to false | boolean |
| legend | no | show the legend; false hides it (G2 `legend`) | boolean |
| title | no | chart title (G2 `title`) | string |
| titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| height | no | fixed height in px (G2 `height`); omit to autofit | integer |
| valueFormat | no | how the y value reads in the tooltip: a template in which `{value}` is the number, e.g. `{value} ms` or `{value} %`. Absent, the bare number. | string |
| tooltipFields | no | extra rows on the tooltip of a point, each read from a field of that point's own row (a RESTAction can send a sentence per point, e.g. the interval a p95 falls in and how many calls it is of). A point whose field is absent or null shows no such row, and a slot with no data (`slotField` missing) shows none at all. With several series (`colorField`) each row is named after its series. | array |
| tooltipFields[].field | yes | the row field to show | string |
| tooltipFields[].label | no | the row's name in the tooltip, e.g. `Interval`; absent, the row carries only the series name (or nothing) and the value | string |
| tooltipFields[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| tooltipFields[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| tooltipFields[].format | no | a template in which `{value}` is the field's value, e.g. `{value} calls`. Absent, the value as it is. | string |
| annotations | no | G2 annotation marks passed through (e.g. a peak `point` marker + a dashed `lineX` "now" line); usually computed server-side via a widgetDataTemplate Text inside it follows the viewer's language: a `titleKey`, `textKey` or `labelKey` beside the `title`, `text` or `label` it names is a catalog key, shown instead of the literal when the catalog has an entry (the literal stays as the fallback). | array |
| point | no | render a default circle marker at each data point (G2 composed `point` mark). Improves legibility of sparse series. | boolean |
| scale | no | G2 per-channel scale config (G2 `scale`), e.g. {"y":{"zero":true,"nice":true,"domainMin":0,"domainMax":3,"tickCount":4}}. domainMax is the top of the axis as written: a value above it is drawn past the top of the plot, so set it from the data (at or above the largest value), e.g. in the widgetDataTemplate. | object |
| axis | no | G2 per-channel axis config (G2 `axis`), e.g. {"x":{"tickCount":6},"y":{"tickCount":4}} Text inside it follows the viewer's language: a `titleKey`, `textKey` or `labelKey` beside the `title`, `text` or `label` it names is a catalog key, shown instead of the literal when the catalog has an entry (the literal stays as the fallback). | object |
| xTimeUnit | no | When set, `xField` values are UNIX epoch SECONDS and the x axis is TIME: points are placed by their moment, and ticks are labelled in the VIEWER's time zone, as all text is: 'hour' -> 'HH:MM', with the day ('24 Nov'; '31 Dec 2025' in another year) where it changes; 'day' -> the day. The tooltip gives the point's full date with the zone ('Tue 24 November 2026, 08:00:00 (UTC+1)'). Use this instead of server-side strftime, which is UTC and repeats across days. Annotations sharing `xField` are placed identically, so peak/now marks stay aligned. | `hour` \| `day` |
| legendLabels | no | the text shown for each series (the `colorField` values), in the viewer's language: in the legend and as the series name in the tooltip. A series with no entry is shown as the data names it. The data and `colorMap` keep the raw value. | array |
| legendLabels[].value | yes | the `colorField` value this entry words, as the data carries it | string |
| legendLabels[].label | yes | the text shown for it | string |
| legendLabels[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| legendLabels[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| xLabels | no | the text shown for each x category, in the viewer's language: on the axis ticks and as the tooltip title. An x value with no entry is shown as the chart formats it. The data keeps the raw value. | array |
| xLabels[].value | yes | the data's own value this entry words | string |
| xLabels[].label | yes | the text shown for it | string |
| xLabels[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| xLabels[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| partialLabel | no | the mark of the slot still filling (`slotField` = partial), in the viewer's language: written after its tooltip value and in the legend under the chart. Omit it for "so far". | string |
| partialLabelKey | no | the i18n message key for `partialLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `partialLabel` is shown, so keep writing it. | string |
| partialLabelParams | no | the values for the placeholders of the message `partialLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `partialLabelKey`; if the message needs a value that is not here, `partialLabel` is shown. | object |
| missingLabel | no | the mark of a slot with no data (`slotField` = missing), in the viewer's language: named in the legend under the chart and as the start of the band's tooltip title. Omit it for "No data". | string |
| missingLabelKey | no | the i18n message key for `missingLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `missingLabel` is shown, so keep writing it. | string |
| missingLabelParams | no | the values for the placeholders of the message `missingLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `missingLabelKey`; if the message needs a value that is not here, `missingLabel` is shown. | object |
| slotField | no | The row field that says a slot is not a whole measurement: `partial` for the slot still filling (the one that holds now), `missing` for a slot where nothing was recorded (send its value as null, never 0). Any other value, or none, is a whole slot. A slot with no data breaks the line over a hatched band (the legend names it 'no data', the plot carries no word), whose hover reads 'No data · 25 Nov, 09:50 to 10:20'; the slot still filling ends the line with a dashed segment and a hollow point (the legend names it 'so far'), and its hover value ends 'so far'. A legend entry 'so far' or 'no data' is added under the chart only when such a slot is drawn. With several series a band is drawn only where every series has no data; one series without a value breaks only its own line. Meant for a time axis (`xTimeUnit`), where the band's hover names its times in the viewer's zone. | string |
| colorMap | no | map each colorField category to a Krateo palette colour name (e.g. {"Created":"cyan"}); sets the G2 color scale domain/range so the line + points render in the brand colour, not G2's default blue palette | object |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |


[Examples](../src/examples/widgets/LineChart/LineChart.example.yaml)

---

### Listy

Listy renders an array of items, following the Ant Design List API (grid, itemLayout, size, bordered, split, header, footer). Each dataSource element is rendered via itemTemplate, or as a child widget when it carries a resourceRefId. Named 'Listy' (antd's successor to the deprecated List) because k8s reserves the 'List' kind. Supersedes DataGrid.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| grid | no | antd List grid layout (ListGridType); presence enables grid mode | object |
| grid.gutter | no | Spacing between grid columns, in pixels. Mirrors antd List `grid.gutter`. | integer |
| grid.column | no | Number of columns at the default breakpoint. Mirrors antd List `grid.column`. | integer |
| grid.xs | no | Number of columns at the extra-small breakpoint. Mirrors antd List `grid.xs`. | integer |
| grid.sm | no | Number of columns at the small breakpoint. Mirrors antd List `grid.sm`. | integer |
| grid.md | no | Number of columns at the medium breakpoint. Mirrors antd List `grid.md`. | integer |
| grid.lg | no | Number of columns at the large breakpoint. Mirrors antd List `grid.lg`. | integer |
| grid.xl | no | Number of columns at the extra-large breakpoint. Mirrors antd List `grid.xl`. | integer |
| grid.xxl | no | Number of columns at the extra-extra-large breakpoint. Mirrors antd List `grid.xxl`. | integer |
| itemLayout | no | antd List itemLayout | `horizontal` \| `vertical` |
| size | no | antd List size | `default` \| `large` \| `small` |
| bordered | no | antd List bordered | boolean |
| split | no | antd List split | boolean |
| loading | no | antd List loading | boolean |
| hideWhenEmpty | no | When there are no items, render nothing (null) instead of the antd Empty 'No data' placeholder. Enables a server-driven conditional section: the RA emits items only when a condition holds (e.g. compositions count == 0), so the section appears/disappears with the data without any client-side logic. | boolean |
| header | no | antd List header (ReactNode in antd; string here) | string |
| headerParams | no | the values for the placeholders of the message `headerKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `headerKey`; if the message needs a value that is not here, `header` is shown. | object |
| headerKey | no | the i18n message key for `header`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `header` is shown, so keep writing it. | string |
| footer | no | antd List footer (ReactNode in antd; string here) | string |
| footerParams | no | the values for the placeholders of the message `footerKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `footerKey`; if the message needs a value that is not here, `footer` is shown. | object |
| footerKey | no | the i18n message key for `footer`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `footer` is shown, so keep writing it. | string |
| footerNavigateTo | no | in-app route the footer opens (e.g. /incidents); when set the footer renders as a link. Not an antd prop: antd's footer is a ReactNode, and a CR can only say where it goes. | string |
| pagination | no | antd List pagination (serializable subset); presence enables client-side paging of the delivered dataSource (e.g. the ~400-card Marketplace grid). Server-side facet/search filters (?extras) shrink the array BEFORE it reaches the widget, so paging composes with them: antd clamps the current page into the filtered range, and a single-page result hides the pager entirely (exception-only chrome). Absent = antd default (no pagination). | object |
| pagination.pageSize | yes | antd pagination.pageSize — items per page | integer |
| pagination.position | no | antd List pagination.position (default bottom) | `top` \| `bottom` \| `both` |
| dataSource | no | antd List dataSource. Each element is a data object (rendered via itemTemplate) or { resourceRefId } (rendered as a child widget). | array |
| itemTemplate | no | serializable substitute for antd renderItem: maps a data element's fields to row slots ({dot.path}; {a|b} first-non-empty) | object |
| itemTemplate.primaryText | no | {dot.path} to the row's main label. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:{dot.path}}` ("52 minutes ago"), `{age:…}` ("52 minutes"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), around a {dot.path} that resolves to an ISO (RFC3339) time, e.g. "Opened {ago:{openedAt}} · {ordinal} from this alert"; a resolved value may also carry the token itself (`{ago:2026-11-04T10:10:27Z}`). Text without a token is shown as written (a chip and a statistic tile's title always are). | string |
| itemTemplate.secondaryText | no | {dot.path} to the value shown opposite the primary text. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:{dot.path}}` ("52 minutes ago"), `{age:…}` ("52 minutes"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), around a {dot.path} that resolves to an ISO (RFC3339) time, e.g. "Opened {ago:{openedAt}} · {ordinal} from this alert"; a resolved value may also carry the token itself (`{ago:2026-11-04T10:10:27Z}`). Text without a token is shown as written (a statistic tile's value always is: give it `formats`). | string |
| itemTemplate.subPrimaryText | no | {dot.path} to the line beneath the primary text. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:{dot.path}}` ("52 minutes ago"), `{age:…}` ("52 minutes"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), around a {dot.path} that resolves to an ISO (RFC3339) time, e.g. "Opened {ago:{openedAt}} · {ordinal} from this alert"; a resolved value may also carry the token itself (`{ago:2026-11-04T10:10:27Z}`). Text without a token is shown as written (as is a subPrimaryTextMono pill). | string |
| itemTemplate.subSecondaryText | no | {dot.path} to the line beneath the secondary text. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:{dot.path}}` ("52 minutes ago"), `{age:…}` ("52 minutes"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), around a {dot.path} that resolves to an ISO (RFC3339) time, e.g. "Opened {ago:{openedAt}} · {ordinal} from this alert"; a resolved value may also carry the token itself (`{ago:2026-11-04T10:10:27Z}`). Text without a token is shown as written. | string |
| itemTemplate.description | no | longer body line (2-line clamp); only rendered by the card rowVariant (e.g. a catalog tile description). A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:{dot.path}}` ("52 minutes ago"), `{age:…}` ("52 minutes"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), around a {dot.path} that resolves to an ISO (RFC3339) time, e.g. "Opened {ago:{openedAt}} · {ordinal} from this alert"; a resolved value may also carry the token itself (`{ago:2026-11-04T10:10:27Z}`). Text without a token is shown as written. | string |
| itemTemplate.cardInstalled | no | card rowVariant: a line above the card's footer that says which version is installed and, when another is on offer, which: "Installed here 1.3.0 · update 1.4.0". Both are `{dot.path}` templates over the item, so a card gets it from the data it already has. Drawn only when `version` resolves non-empty; the update half only when `latest` resolves non-empty and differs from `version`. The words are the portal's, in the viewer's language. | object |
| itemTemplate.cardInstalled.version | yes | {dot.path} to the installed version (e.g. `{installedVersion}`). Empty: nothing is drawn | string |
| itemTemplate.cardInstalled.latest | no | {dot.path} to the version on offer (e.g. `{version}`). Empty or the same as `version`: no update half | string |
| itemTemplate.cardCta | no | card-footer call-to-action cue (e.g. "Configure") shown footer-left when a card rowVariant is clickable (navigateTo); rendered as mono amber text + a sliding arrow (a navigation hint, not a button) | string |
| itemTemplate.cardCtaParams | no | the values for the placeholders of the message `cardCtaKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `cardCtaKey`; if the message needs a value that is not here, `cardCta` is shown. | object |
| itemTemplate.cardCtaKey | no | the i18n message key for `cardCta`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `cardCta` is shown, so keep writing it. | string |
| itemTemplate.cardCtaKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the card's call-to-action cue (`cardCta`), so a cue that differs per row reads in the viewer's language. Where the item's field is a non-empty string the card shows that message, filled from `cardCtaParamsField`; the `cardCta` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the cue is `cardCta` (or the message `cardCtaKey` names), as before. | string |
| itemTemplate.cardCtaParamsField | no | optional, with `cardCtaKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.subPrimaryPlacement | no | where a default row draws `subPrimaryText`: `below` (under the title, in the row's text block; what an unset field draws) or `inline` (on the title's own line after a middle dot, muted and at body weight: "Name · Met"). Each part keeps its own catalog words (`primaryTextKeyField`, `subPrimaryTextKeyField`), so the two are translated apart and joined. | `below` \| `inline` |
| itemTemplate.trailingText | no | {dot.path} to a short note at the row's end, in a slot of its own after `subSecondaryText` (a version beside the namespace, which share no slot). Mono, muted, on one line. Drawn only when it resolves non-empty. | string |
| itemTemplate.trailingTextKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's trailing note (`trailingText`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `trailingTextParamsField`; the `trailingText` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template. | string |
| itemTemplate.trailingTextParamsField | no | optional, with `trailingTextKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.subSecondaryPlacement | no | where a default row draws `subSecondaryText`: `right` (the end of the row, with the tag; what an unset field draws) or `left` (under `subPrimaryText`, in the row's text block; the tag, the link and the actions stay at the end). | `left` \| `right` |
| itemTemplate.reserveActionSlot | no | when true, a default row with no actions keeps the width its action slot takes on the row with the widest set of actions in the list (measured from the labels the list draws, so it follows the viewer's language), so the right-hand text of every row ends at the same x. Unset or false, a row with no actions uses the full width, as before. | boolean |
| itemTemplate.icon | no | {dot.path} to an icon name, or a literal name, shown at the row leading edge. | string |
| itemTemplate.iconVariant | no | leading-indicator style: avatar (solid disc + glyph, default), tile (soft-tint rounded square + glyph), dot (small status dot + halo), inline (the glyph alone, no tile or disc, in the row's color and on the height of the primary text's first line: a check or a cross before a sentence) | `avatar` \| `tile` \| `dot` \| `inline` |
| itemTemplate.tileVariant | no | statistic rowVariant: the tile's antd Card `variant`. outlined (default) frames each tile; borderless draws none, for a strip that already sits in a Card | `outlined` \| `borderless` |
| itemTemplate.tileTitleVariant | no | statistic rowVariant: how the tile's title is drawn. default is the body-size bold title; eyebrow is a small uppercase mono label above the number | `default` \| `eyebrow` |
| itemTemplate.tileDividers | no | statistic rowVariant: true draws a thin vertical divider between neighbouring tiles of a strip, for a strip that sits in a Card with `tileVariant: borderless`. Unset or false: none | boolean |
| itemTemplate.tileSize | no | statistic rowVariant: compact draws a smaller number and tighter padding than default, for a strip that is a side note of a page and not its lead | `default` \| `compact` |
| itemTemplate.subPrimaryTextLinks | no | statistic rowVariant: links drawn inside the caption (`subPrimaryText`), where it names them. Each entry's `token` is a placeholder written in the caption as `{<token>}` (e.g. "from {alerts}"); the tile writes the link there. `label` and `href` are `{dot.path}` templates resolved against the item; an entry draws only when both resolve non-empty, otherwise its placeholder is dropped. An in-app route goes through the router, an http(s) URL opens in a new tab; any other scheme is shown as text. The whole-tile `navigateTo` is unchanged and a click on the link does not reach it | array |
| itemTemplate.subPrimaryTextLinks[].token | yes | the placeholder name used in the caption as `{<token>}`; letters, digits, `-` and `_`. It must not be a field of the item, or the field's value is written there instead | string |
| itemTemplate.subPrimaryTextLinks[].label | yes | the link's text: a literal or `{dot.path}` template resolved against the item. To translate it, name a catalog message in `labelKey` (with `labelParams` for its placeholders): the viewer's text replaces the label, and the message is a fixed sentence, not a template | string |
| itemTemplate.subPrimaryTextLinks[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| itemTemplate.subPrimaryTextLinks[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| itemTemplate.subPrimaryTextLinks[].href | no | the link's destination: a `{dot.path}` template resolved against the item. Give `href` or `actionId` | string |
| itemTemplate.subPrimaryTextLinks[].actionId | no | instead of going somewhere, run one of this widget's `actions` (the id of an entry of its action map, the same ones `rowActions` name) with the item as payload: the caption word is a button drawn as a link, and a click on it does not reach the tile. An action the widget does not define, or whose resource the caller may not use, draws the words as plain text (an undefined id is reported once in the console). When both `actionId` and `href` are given, the action runs. Give `href` or `actionId` | string |
| itemTemplate.highlight | no | statistic rowVariant: {dot.path} to a boolean the RESTAction computes. true draws the tile's border in its `color` (in the text colour when it has none), anything else leaves the neutral border. The tile never reads its own value to decide. Absent: the border follows `color`. A borderless tile has no border to highlight | string |
| itemTemplate.rowVariant | no | row layout: default (antd List.Item.Meta — avatar + stacked title/description) | tree (tight single-line mono Relations row: status dot + primaryText + muted inline subPrimaryText + right-aligned colored secondaryText) | card (full antd Card tile — icon-tile + name + version badge (subPrimaryText) + category tag (secondaryText) + description + a footer of rowActions as visible buttons — the Marketplace catalog grid) | chip (compact navigable filter pill — primaryText label + optional count, solid/amber when the item's active flag is set — the data-driven Marketplace facet chips; a chip whose data element carries `removable: true` is an applied filter: a trailing remove mark, the accessible name "Remove filter: <primaryText>", and its navigateTo is the URL without that value) | statistic (one tile of a stats strip: an antd Card holding an antd Statistic, primaryText the title, secondaryText the value, subPrimaryText a secondary caption; `color` tints the value and frame ONLY when it resolves, so the healthy majority stays neutral; without `grid` the tiles fill the row and reflow as it narrows) | `default` \| `tree` \| `card` \| `chip` \| `statistic` |
| itemTemplate.secondaryTextAsTag | no | render secondaryText as a soft-tint Tag pill (e.g. a category) instead of plain text | boolean |
| itemTemplate.secondaryTextColor | no | the colour of `secondaryText` when it is a tag (a search hit's type pill), chosen like `color` from the item. Absent: the pill takes the row's `color`, as it always did. Set it to keep the pill neutral while the dot and a state pill carry the colour. | object |
| itemTemplate.secondaryTextColor.value | no | {dot.path} to the value the colour is chosen from. | string |
| itemTemplate.secondaryTextColor.map | no | Maps a resolved value to a colour token, for example `Ready` to green. | object |
| itemTemplate.secondaryTextColor.default | no | Colour used when the resolved value is absent from the map. | string |
| itemTemplate.primaryTextKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's main label (`primaryText`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `primaryTextParamsField`; the `primaryText` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template, as before. | string |
| itemTemplate.primaryTextParamsField | no | optional, with `primaryTextKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.secondaryTextKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's value shown opposite it (`secondaryText`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `secondaryTextParamsField`; the `secondaryText` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template, as before. | string |
| itemTemplate.secondaryTextParamsField | no | optional, with `secondaryTextKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.subPrimaryTextKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's line beneath the label (`subPrimaryText`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `subPrimaryTextParamsField`; the `subPrimaryText` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template, as before. | string |
| itemTemplate.subPrimaryTextParamsField | no | optional, with `subPrimaryTextKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.subSecondaryTextKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's line beneath the value (`subSecondaryText`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `subSecondaryTextParamsField`; the `subSecondaryText` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template, as before. | string |
| itemTemplate.subSecondaryTextParamsField | no | optional, with `subSecondaryTextKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.descriptionKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the row's card body line (`description`), so words the data builds read in the viewer's language. Where the item's field is a non-empty string the row shows that message, filled from `descriptionParamsField`; the `description` template is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the slot is its template, as before. | string |
| itemTemplate.descriptionParamsField | no | optional, with `descriptionKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.extraTag | no | a second pill beside `secondaryText` when that is a tag (a search hit's state beside its type), and on a card beside its state and kind tags. Drawn only when `text` resolves non-empty, so a row with no state shows one pill, exactly as without it. | object |
| itemTemplate.extraTag.text | no | {dot.path} template for the pill's words, resolved against the item (data, shown as delivered). | string |
| itemTemplate.extraTag.textKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the pill's words, so words the data builds read in the viewer's language. Where the item's field is a non-empty string the pill shows that message, filled from `textParamsField`; `text` is shown where the catalog has no entry for the key, and where the item has no key. Unset, the pill is `text`, as before. | string |
| itemTemplate.extraTag.textParamsField | no | optional, with `textKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.extraTag.color | no | the pill's colour, resolved per item like the row's own `color`. | object |
| itemTemplate.extraTag.color.value | no | {dot.path} to the value the colour is chosen from. | string |
| itemTemplate.extraTag.color.map | no | Maps a resolved value to a colour token, for example `Ready` to green. | object |
| itemTemplate.extraTag.color.default | no | Colour used when the resolved value is absent from the map. | string |
| itemTemplate.linkText | no | the words of a link at the row's right-hand end that goes to a place of its own, apart from the whole-row `navigateTo` ("Open in Marketplace →", a prerequisite's blueprint). `{dot.path}` placeholders resolve against the item. Drawn only when `linkText` and `linkTo` both resolve non-empty. | string |
| itemTemplate.linkTextParams | no | the values for the placeholders of the message `linkTextKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `linkTextKey`; if the message needs a value that is not here, `linkText` is shown. | object |
| itemTemplate.linkTextKey | no | the i18n message key for `linkText`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `linkText` is shown, so keep writing it. | string |
| itemTemplate.linkTo | no | {dot.path} template for where `linkText` goes: an in-app route (starts with a single `/`) opens through the router, an http(s) URL opens in a new tab with `noopener noreferrer`. Any other value (`javascript:`, `data:`, `//host`) is not a link: the words are drawn as plain text. | string |
| itemTemplate.primaryTextStrong | no | named after antd Typography's `strong`: false draws a default row's primary text at regular weight, for a row that is a sentence (a check or a cross before it) and not a title; unset keeps it bold. A card, chip, tree or statistic row keeps its own type. | boolean |
| itemTemplate.subPrimaryTextMono | no | render subPrimaryText as a small mono bordered pill (e.g. an event involvedObject Kind/name ref) instead of plain sub-text | boolean |
| itemTemplate.highlightSlots | no | which text slots `highlightTerm` marks. Absent: `primaryText` only, so a type pill or a status word in another slot is not marked. | array |
| itemTemplate.highlightTerm | no | a term to emphasise in the row's text: each case-insensitive occurrence in the slots `highlightSlots` names (`primaryText` when absent) is drawn marked (a tint behind it, a weight heavier). A `{path}` template resolved against the item like the slots, so it can name a field the data source copied from the page's URL extras (`{q}`), or a literal. Text stays text: the term is compared as plain text (no pattern, no markup), so characters like `.*` or `<` match only themselves, and nothing from the data is read as HTML. A slot holding a time token is not marked. | string |
| itemTemplate.ellipsis | no | one line each for primaryText and subPrimaryText in the default row, the full text in a tooltip (antd Typography ellipsis) | boolean |
| itemTemplate.navigateTo | no | per-item navigation target ({dot.path} template, e.g. {link}); when it resolves non-empty the row becomes clickable and navigates there (SPA route) | string |
| itemTemplate.health | no | Deprecated, not read since 1.8.182: it fed the page header's worst-child pill, which is gone. Kept so charts that still set it validate | string |
| itemTemplate.color | no | Resolves the row's accent colour per item, so colour carries meaning from the data rather than being fixed by the author. | object |
| itemTemplate.color.value | no | {dot.path} to the value the colour is chosen from. | string |
| itemTemplate.color.map | no | Maps a resolved value to a colour token, for example `Ready` to green. | object |
| itemTemplate.color.default | no | Colour used when the resolved value is absent from the map. | string |
| itemTemplate.status | no | an at-a-glance status indicator (a Font Awesome glyph) rendered top-right of the `card` rowVariant. Each field is a {dot.path} resolved per item; the raw-value -> glyph/colour mapping is computed server-side (jq in the RESTAction), so the widget stays strongly typed. E.g. a blueprint's CompositionDefinition Ready condition resolved to {readyIcon}/{readyColor}/{readyReason}. | object |
| itemTemplate.status.icon | no | {dot.path} to the resolved Font Awesome icon name (e.g. {readyIcon}) | string |
| itemTemplate.status.color | no | {dot.path} to the resolved palette colour (e.g. {readyColor}) | string |
| itemTemplate.status.tooltip | no | {dot.path} tooltip text shown on hover (e.g. {readyReason}) | string |
| itemTemplate.status.tooltipKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the tooltip, so a tooltip the data builds ("Installed · v2.2") reads in the viewer's language. A non-empty string there makes the tooltip that message, filled from `tooltipParamsField`; `tooltip` is the text shown where the catalog has no entry for the key and where the item has no key. | string |
| itemTemplate.status.tooltipParamsField | no | optional, with `tooltipKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.bar | no | per-row horizontal Progress bar (the reconciliation-rail row): an antd Progress line whose percent + stroke colour are resolved per item | object |
| itemTemplate.bar.percent | no | {dot.path} to a 0-100 number (e.g. {healthPercent}) | string |
| itemTemplate.bar.color | no | Resolves the bar's stroke colour per item. | object |
| itemTemplate.bar.color.value | no | {dot.path} to the value the stroke colour is chosen from. | string |
| itemTemplate.bar.color.map | no | Maps a resolved value to a stroke colour token. | object |
| itemTemplate.bar.color.default | no | Stroke colour used when the resolved value is absent from the map. | string |
| itemTemplate.bar.label | no | optional trailing {dot.path} label (e.g. the % text or 7/7) | string |
| itemTemplate.bar.labelKeyField | no | optional: the name of a field of each item that holds a catalog message KEY for the bar's label, so a count the data builds ("5 · 3 need attention") reads in the viewer's language. Where the item's field is a non-empty string the bar shows that message, filled from `labelParamsField`; `label` is the text shown where the catalog has no entry for the key, and where the item has no key. Unset, the label is its template, as before. | string |
| itemTemplate.bar.labelParamsField | no | optional, with `labelKeyField`: the name of a field of each item holding the ICU values of that message, as an object or as the JSON text of one, e.g. `{"count": 3}`. | string |
| itemTemplate.bar.tooltip | no | {dot.path} tooltip text shown when the bar's label is hovered or focused (e.g. {rail.reason}). Resolving to empty leaves the label without a tooltip. | string |
| itemTemplate.bar.variant | no | Bar style: `line` for a standalone progress line, `rail` for the denser reconciliation-rail treatment. | `line` \| `rail` |
| itemTemplate.formats | no | Per-field rendering applied after each {dot.path} resolves. | object |
| itemTemplate.formats.primaryText | no | How the resolved value is rendered: `text` verbatim; or, when it is an ISO (RFC3339) time, in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old ("7 weeks"), `ago` how long ago, in a sentence ("52 minutes ago"), `moment` a point in time ("4 Nov, 11:10"; "10 Sep 2025, 09:30" in another year), `date` the day alone ("4 Nov"). `relative` is the older name for `age` and `datetime` for `moment`. Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. | `text` \| `age` \| `ago` \| `moment` \| `date` \| `datetime` \| `relative` |
| itemTemplate.formats.secondaryText | no | How the resolved value is rendered: `text` verbatim; or, when it is an ISO (RFC3339) time, in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old ("7 weeks"), `ago` how long ago, in a sentence ("52 minutes ago"), `moment` a point in time ("4 Nov, 11:10"; "10 Sep 2025, 09:30" in another year), `date` the day alone ("4 Nov"). `relative` is the older name for `age` and `datetime` for `moment`. Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. | `text` \| `age` \| `ago` \| `moment` \| `date` \| `datetime` \| `relative` |
| itemTemplate.formats.subPrimaryText | no | How the resolved value is rendered: `text` verbatim; or, when it is an ISO (RFC3339) time, in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old ("7 weeks"), `ago` how long ago, in a sentence ("52 minutes ago"), `moment` a point in time ("4 Nov, 11:10"; "10 Sep 2025, 09:30" in another year), `date` the day alone ("4 Nov"). `relative` is the older name for `age` and `datetime` for `moment`. Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. | `text` \| `age` \| `ago` \| `moment` \| `date` \| `datetime` \| `relative` |
| itemTemplate.formats.subSecondaryText | no | How the resolved value is rendered: `text` verbatim; or, when it is an ISO (RFC3339) time, in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old ("7 weeks"), `ago` how long ago, in a sentence ("52 minutes ago"), `moment` a point in time ("4 Nov, 11:10"; "10 Sep 2025, 09:30" in another year), `date` the day alone ("4 Nov"). `relative` is the older name for `age` and `datetime` for `moment`. Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. | `text` \| `age` \| `ago` \| `moment` \| `date` \| `datetime` \| `relative` |
| itemTemplate.rowActions | no | per-row action controls rendered on each row as a kebab (⋯) menu or as buttons (see rowActionsDisplay); each entry references an action id from widgetData.actions and is fired with the row's data as the action payload (customPayload). Distinct from navigateTo (whole-row click). | array |
| itemTemplate.rowActions[].actionId | yes | id of an action defined in widgetData.actions to fire when this menu item is clicked | string |
| itemTemplate.rowActions[].label | yes | menu item label. On a card row (rowVariant: card) it may carry {path} placeholders resolved against the row's data like the itemTemplate's own slots (e.g. '{actionLabel}'), so rows can name different verbs; a card action whose label resolves empty is not rendered on that row. A label without placeholders is shown as written, and so is every label outside the card rowVariant. | string |
| itemTemplate.rowActions[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| itemTemplate.rowActions[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| itemTemplate.rowActions[].icon | no | optional Font Awesome icon name for the menu item; on a card row, {path} placeholders resolve against the row's data like the label's | string |
| itemTemplate.rowActions[].danger | no | render the menu item in a destructive (red) style | boolean |
| itemTemplate.rowActions[].type | no | the button's emphasis where row actions show as buttons (a List card footer, or rowActionsDisplay: buttons). Unset: the first action is primary and the rest default. Set default on the first to have no primary. Ignored in the kebab menu. | `primary` \| `default` |
| itemTemplate.rowActions[].visibleWhenKey | no | optional: the valueKey of a field of the row's data that decides, row by row, whether this action is shown. The action is drawn on a row whose field at this key is the string "true"; on every other row it is absent (not disabled): a field that is missing or holds any other value (a boolean included) hides it, so a RESTAction that forgets the cell never offers an action it did not mean to. A row with no visible action has an empty action slot (no kebab, no buttons). The field needs no slot in the template. Unset, the action is shown on every row, exactly as without it. | string |
| itemTemplate.rowActions[].disabledWhenKey | no | optional: the key of a field of the row that decides, row by row, whether this action is drawn disabled: on a row where that field is the string "true" the control stays visible but cannot be used, and shows `disabledReason` (on hover and focus for buttons, under the label in the menu). Any other value, or a missing field, leaves it enabled, and the server still decides. Build the field from an access review so a person who may not act sees why. Unset, the action is never disabled. | string |
| itemTemplate.rowActions[].disabledReason | no | why the action is disabled on a row where `disabledWhenKey` is "true", one plain sentence ("You need edit access to scale this"). Read as the control's description. Without it the control is disabled with no reason, so always set it. | string |
| itemTemplate.rowActions[].disabledReasonKey | no | the i18n message key for `disabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `disabledReason` is shown, so keep writing it. | string |
| itemTemplate.rowActions[].disabledReasonParams | no | the values for the placeholders of the message `disabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `disabledReasonKey`; if the message needs a value that is not here, `disabledReason` is shown. | object |
| itemTemplate.rowActions[].disabledReasonKeyField | no | optional: the name of a field of the row that holds a catalog message KEY for that row's reason (e.g. `notReadyReasonKey`), so each row says its own why in the viewer's language. On a row where the field is a non-empty string the action is drawn disabled and shows that message, filled with the values of `disabledReasonParamsField`, in place of `disabledReason`; `disabledReason` is still the text shown where the catalog has no entry for the key. An empty or missing field leaves the action enabled (or disabled by `disabledWhenKey`, with `disabledReason`). Unset, every row uses `disabledReason`. | string |
| itemTemplate.rowActions[].disabledReasonParamsField | no | optional, with `disabledReasonKeyField`: the name of a field of the row holding the ICU values of that message, as an object or as the JSON text of one (a Table cell's `stringValue`), e.g. `{"crd": "redis"}`. Unset, the message is filled with no values. | string |
| itemTemplate.rowActions[].inline | no | optional: draw this action as a visible text link beside the row's kebab instead of inside it, so the one verb people come to the row for ("Manage access") is one click away and the rest stay in the menu. Read only in the default `menu` display (the `buttons` display already shows every verb); when every action of the row is inline the kebab is not drawn. A disabled inline action shows its `disabledReason` like a button does. Unset, the action is a menu item, as before. | boolean |
| itemTemplate.rowActions[].intent | no | optional: `agentiko` draws this action as the entry point to the Agentiko agent, exactly as the Agentiko Button widget does: the gradient fill and mark (outlined with `type: default`); with the agent not licensed, outlined with a lock and a reason a keyboard reaches, still live (its action opens the rail on the licence panel); with the agent unreachable, disabled with that reason. Point `actionId` at a navigate action whose path is the `?ask=` prompt. In the kebab the item keeps the mark or the lock beside its label and its reason under it. Unset, an ordinary action. | `agentiko` |
| itemTemplate.rowActionsDisplay | no | how the default rowVariant presents rowActions: menu (a kebab (⋯) at the row's end, default) | buttons (antd Buttons at the row's end, in declared order: the first primary, the rest default, a danger entry as danger). The whole-row click (navigateTo) is unchanged either way. The card rowVariant renders buttons, unless a chart writes menu: then the card draws the kebab (the same items, visibility and disabled reasons) at the end of its footer, after the cue. | `menu` \| `buttons` |
| sseEndpoint | no | optional SSE endpoint to stream items from (Krateo extension) | string |
| sseTopic | no | optional SSE subscription topic (Krateo extension) | string |
| prefix | no | Filters prefix (Krateo extension) | string |
| maxItems | no | max items kept when streaming (Krateo extension, default 200) | integer |
| actions | no | the actions of the widget (canonical map; see src/schemas/actions.schema.json). Referenced per-row by itemTemplate.rowActions. | object |
| actions.rest | no | rest api call actions triggered by the widget | array |
| actions.rest[].id | yes | unique identifier for the action | string |
| actions.rest[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| actions.rest[].target | no | builds the object this action writes to from the row it was fired on, so ONE row action serves a list of mixed kinds (Pause on every row of the Compositions list). Each value is text with `${field}` placeholders of the row (a Table or Listy row action; the fields are the row's own values). Without a `resourceRefId` the target is the whole destination: give it a `verb` and the action's own `payload` (no ref is declared, so there is nothing for snowplow to filter on a placeholder). With one, the ref's verb and payload are used and only its path is replaced by the target. A row on which any placeholder has no plain value gets NO action (it is not drawn), and if one is fired anyway nothing is sent and the person is told: a write never goes to a half-built target. Confirmations (including typeToConfirm), `disabledWhenKey` and `disabledReason` work unchanged, and the write is made with the caller's own permissions. | object |
| actions.rest[].target.verb | no | the write's verb when the action names no `resourceRefId`. With a `resourceRefId` it is ignored: the ref's verb is used. | `POST` \| `PUT` \| `PATCH` \| `DELETE` |
| actions.rest[].target.apiVersion | yes | the object's apiVersion, e.g. `${apiVersion}` (`group/version`, or `v1` for the core group) | string |
| actions.rest[].target.resource | yes | the object's plural resource name, e.g. `${resource}` | string |
| actions.rest[].target.name | yes | the object's name, e.g. `${name}` | string |
| actions.rest[].target.namespace | no | the object's namespace, e.g. `${namespace}`. Leave it out for a cluster-scoped object. | string |
| actions.rest[].target.subresource | no | optional: a SUBRESOURCE of the object, e.g. `status`, so a write that must go to the subresource (approving or revoking an object by a PATCH on its `status`) reaches it. Passed to snowplow's `/call` as the `subresource` query parameter, which bypasses the cache for it. One path segment: lowercase letters, digits and `-`, starting and ending with a letter or digit (no `/`, `?`, `#` or `%`); anything else makes the target unbuildable and nothing is sent. A step-up policy that gates the write must name it `<resource>/<subresource>` (e.g. `grants/status`); one that names only `<resource>` does not cover it. Unset: no subresource, the write goes to the object as it always did. | string |
| actions.rest[].requireConfirmation | no | whether user confirmation is required before triggering the action | boolean |
| actions.rest[].confirmation | no | the words of the confirmation this action opens before it runs, written for the person deciding. It does not add a dialog: it changes the words of the one write confirmation that opens anyway (every POST, PUT, PATCH and DELETE, and a read-only action with requireConfirmation). When set, that dialog shows this title, message, optional alert and OK label, and folds its own technical facts (verb, resource, cluster, namespace and the YAML it will send) under a collapsed "What will be sent" disclosure. Without it, the dialog shows those facts as its body. Like any widgetData field it can be filled from widgetDataTemplate (forPath: actions.rest[0].confirmation). | object |
| actions.rest[].confirmation.title | yes | the dialog title: a question naming what will happen, e.g. "Uninstall my-blueprint?" | string |
| actions.rest[].confirmation.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.rest[].confirmation.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.rest[].confirmation.message | yes | one or two sentences under the title saying what the action does, e.g. "This removes the blueprint my-blueprint from the Platform." | string |
| actions.rest[].confirmation.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| actions.rest[].confirmation.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| actions.rest[].confirmation.alert | no | an antd Alert under the message, for what the person should know before confirming (e.g. the compositions created from a blueprint). Leave it out when there is nothing to say. | object |
| actions.rest[].confirmation.alert.type | yes | the Alert's type: warning (amber), info or error | `warning` \| `info` \| `error` |
| actions.rest[].confirmation.alert.message | yes | the Alert's text, e.g. "1 composition was created from it." | string |
| actions.rest[].confirmation.alert.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| actions.rest[].confirmation.alert.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| actions.rest[].confirmation.alert.items | no | the objects the Alert is about, one line each under its text | array |
| actions.rest[].confirmation.alert.items[].label | yes | the object's name | string |
| actions.rest[].confirmation.alert.items[].href | no | where the label links to; it opens in a new tab, so the confirmation stays open | string |
| actions.rest[].confirmation.alert.items[].tag | no | a short neutral tag after the label, e.g. the object's own state word (Ready, Paused) | string |
| actions.rest[].confirmation.alert.items[].tagParams | no | the values for the placeholders of the message `tagKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tagKey`; if the message needs a value that is not here, `tag` is shown. | object |
| actions.rest[].confirmation.alert.items[].tagKey | no | the i18n message key for `tag`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tag` is shown, so keep writing it. | string |
| actions.rest[].confirmation.changes | no | the form values this confirmation lists as old to new, one line each, so the person sees what a Save changes. Each entry names a field of the submitting Form and the words the person knows it by. The Form fills `from` (what the form opened with) and `to` (what is being saved) when it submits, and the dialog lists only the entries whose value changed. An action no Form submits has no form values, so lists nothing. | array |
| actions.rest[].confirmation.changes[].name | yes | the Form field's name: the key the Form collects the value under | string |
| actions.rest[].confirmation.changes[].label | yes | what the person calls the field, e.g. "Primary colour" | string |
| actions.rest[].confirmation.changes[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| actions.rest[].confirmation.changes[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| actions.rest[].confirmation.changes[].from | no | filled in by the Form, not authored: the value the form opened with; empty when the field had none | string |
| actions.rest[].confirmation.changes[].to | no | filled in by the Form, not authored: the value being saved; empty when the field is now empty | string |
| actions.rest[].confirmation.typeToConfirm | no | asks the person to type a name before the OK button is enabled, so a destructive action cannot be confirmed by habit. The dialog shows an input labelled with the name to type; OK stays disabled until the typed text equals `value` exactly (surrounding spaces are ignored, capitals count). The dialog's own words come from the catalog, not from here. `value` may contain `${field}` placeholders, filled at click time from the row the action was fired on (Table and Listy rowActions) or from the submitting Form's values, so one action serves every row; a field that holds a list is said the way a person would ("a, b and c", "a, b, c and 4 more", "none"), never as JSON; the same `${field}` placeholders work in this confirmation's title, message, alert and OK label, and in the values of its `...Params`. If a placeholder in `value` cannot be filled, the action does not run and the person is told so: the gate is never dropped. | object |
| actions.rest[].confirmation.typeToConfirm.value | yes | the exact text the person must type, e.g. the object's name, or `${name}` to take it from the clicked row | string |
| actions.rest[].confirmation.okLabel | yes | the OK button's label: the verb the action performs, e.g. "Uninstall". The button is danger-styled when the write deletes, as without a confirmation | string |
| actions.rest[].confirmation.okLabelParams | no | the values for the placeholders of the message `okLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okLabelKey`; if the message needs a value that is not here, `okLabel` is shown. | object |
| actions.rest[].confirmation.okLabelKey | no | the i18n message key for `okLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okLabel` is shown, so keep writing it. | string |
| actions.rest[].errorMessage | no | a message that will be displayed inside a toast in case of error | string |
| actions.rest[].errorMessageParams | no | the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown. | object |
| actions.rest[].errorMessageKey | no | the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it. | string |
| actions.rest[].errorMessageCases | no | what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change. | array |
| actions.rest[].errorMessageCases[].status | no | the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status. | string |
| actions.rest[].errorMessageCases[].when | no | a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone. | string |
| actions.rest[].errorMessageCases[].key | yes | the i18n message key of the sentence to show, as `<area>.<widget>.<field>`. | string |
| actions.rest[].errorMessageCases[].params | no | the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives. | object |
| actions.rest[].errorMessageCases[].fallback | no | the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`. | string |
| actions.rest[].fanOutPath | no | name of an ARRAY field in the submitted values: the action fans out into ONE ordered write per element (for each write, that field is replaced by the single element before payload/payloadToOverride interpolation). The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics); onEventNavigateTo is not supported on a fan-out action | string |
| actions.rest[].ops | no | ordered list of DISTINCT writes applied as ONE gated set (e.g. one Form submit creating a Role AND its RoleBinding): each op resolves its OWN resourceRefId (verb + path + payload base) and builds its OWN payload/payloadToOverride against the SAME submitted values. The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics). Mutually exclusive with fanOutPath; onEventNavigateTo is not supported on a multi-op action. The action's own top-level payload/payloadToOverride are IGNORED when ops is present and its top-level resourceRefId is ignored for dispatch (it must still name a valid resource ref — point it at the first op's) | array |
| actions.rest[].ops[].resourceRefId | yes | the identifier of the resource ref this op targets: its verb (must be mutating), path and payload base | string |
| actions.rest[].ops[].fanOutPath | no | name of an ARRAY field in the submitted values: this op expands into ONE write per element, in the array's order (for each write that field is replaced by the single element before payload/payloadToOverride interpolation), e.g. one DELETE per access grant beside the DELETE of the user. An array with nothing in it adds no write. Absent: the op is one write. Not the action's own top-level fanOutPath, which stays exclusive with ops | string |
| actions.rest[].ops[].payload | no | static payload sent with this op's request | object |
| actions.rest[].ops[].payloadToOverride | no | list of this op's payload fields to override dynamically (values interpolate against the same submitted values as every other op) | array |
| actions.rest[].ops[].payloadToOverride[].name | yes | name of the field to override | string |
| actions.rest[].ops[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| actions.rest[].successMessage | no | a message that will be displayed inside a toast in case of success | string |
| actions.rest[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| actions.rest[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| actions.rest[].verify | no | makes the action check that a write really took effect, for a server that answers 2xx while silently ignoring part of the request (a CRD that prunes a field it does not know, say). A `${…}` jq expression evaluated after a 2xx over the same input as `successMessage`: the object the server answered is `.response`, the request body is `.json`. The check passes only when the result is exactly `true`; `false`, any other value, or an expression that fails to evaluate is a failed check. Write a comparison (`==`, `!=`, `and`, `//`), never an expression that returns text: the answer is read as JSON, so the text "true" would also read as true. Wanting a field set: `${ .response.spec.disabled == true }`; wanting it false or removed: `${ (.response.spec.disabled // false) != true }`. When the check fails the person gets a WARNING with `verifyFailedMessage` instead of the success toast, and nothing that follows only a success (navigating away, closing the form) happens; the page is refreshed as after any write. Applies to a single write: it is refused with `ops`, `fanOutPath` or `onEventNavigateTo`. | string |
| actions.rest[].verifyFailedMessage | no | what the warning says when `verify` fails. Unset: a generic text saying the write was accepted but the change did not take effect. Like `successMessage` it may be a `${…}` jq expression. | string |
| actions.rest[].verifyFailedMessageKey | no | the i18n message key for `verifyFailedMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `verifyFailedMessage` is shown, so keep writing it. | string |
| actions.rest[].verifyFailedMessageParams | no | the values for the placeholders of the message `verifyFailedMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `verifyFailedMessageKey`; if the message needs a value that is not here, `verifyFailedMessage` is shown. | object |
| actions.rest[].confirmAgentOnly | no | for a write to the person's OWN preferences (their saved layout, say): a click the person makes writes at once, with no write confirmation, because they just chose it on the page. The same action pressed on their behalf by an agent (Agentiko) keeps the standard write confirmation, with the words of `confirmation`. The write is audited either way, and carries no confirmation id when nobody confirmed it. Leave it unset for anything that is not the person's own setting. | boolean |
| actions.rest[].undo | no | makes the success toast carry an Undo button. Pressed, it sends the SAME request again (same target, verb and payload) with the fields of `restore` put back, so it undoes what the action replaced: give it the values as they were, which a widgetDataTemplate fills from the data (forPath: actions.rest[0].undo.restore). The values are literal text, never `${…}`. The toast stays for ten seconds, or until Undo is pressed. Undo is a write like any other: it is audited and, unless the action sets `confirmAgentOnly`, it asks for the standard write confirmation. | object |
| actions.rest[].undo.label | no | the Undo button's text. Absent, "Undo". | string |
| actions.rest[].undo.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| actions.rest[].undo.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| actions.rest[].undo.restore | yes | the payload fields the undo puts back, each as it was before the action | array |
| actions.rest[].undo.restore[].name | yes | path of the field in the request body | string |
| actions.rest[].undo.restore[].value | yes | the field's value as it was, as literal text | string |
| actions.rest[].onSuccessNavigateTo | no | url to navigate to after successful execution | string |
| actions.rest[].onSuccessSetExtras | no | extras the page's other widgets read, set from the answer once the write succeeded: key -> a `${…}` jq expression over the same input as `successMessage` (the object the server answered is `.response`, the request body is `.json`), or plain text kept as written. They live in this page's memory only: never in the address bar or the history, never stored, and they ride in the body of the sibling widgets' reads, not their URL. A value that is a string, number or boolean is kept as text; anything else is kept as its JSON text. Each value is cut at 512 characters and at most 16 keys are kept, so put a flag or a short message here and a long result in a stored object the sibling reads. A sibling reads them as `.<key>` in its `widgetDataTemplate` (snowplow merges extras into the top level of the template data, and a key the data already has wins over an extra of the same name, so choose names the page's RESTActions do not use); setting one reloads every widget on the page. `slice` and `error` are refused, and so is any name a RESTAction on the page uses as a stage name or `errorKey` (snowplow answers that read with a 400): give the keys a distinctive prefix, such as `probe` Leaving the page clears them all, and a Form's `clearExtrasOnEdit` clears chosen ones when a value is edited. Nothing is set when the write fails (see `onErrorSetExtras`). Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| actions.rest[].onErrorSetExtras | no | the same as `onSuccessSetExtras`, for a write the server refused: key -> a `${…}` jq expression over the error body as `.response` (and the request body as `.json`), or plain text. Lets a sibling widget show why a probe failed. A transport failure with no answer sets nothing. Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| actions.rest[].onEventNavigateTo | no | conditional navigation triggered by a specific event | object |
| actions.rest[].onEventNavigateTo.eventReason | yes | identifier of the awaited event reason | string |
| actions.rest[].onEventNavigateTo.url | yes | url to navigate to when the event is received | string |
| actions.rest[].onEventNavigateTo.timeout | no | the timeout in seconds to wait for the event | integer |
| actions.rest[].onEventNavigateTo.reloadRoutes | no | Re-fetch the route table before navigating. Set it when the action creates its own destination — publishing a new page, for example — so the route exists by the time the navigation happens. | boolean |
| actions.rest[].onEventNavigateTo.loadingMessage | no | message to display while waiting for the event | string |
| actions.rest[].onEventNavigateTo.loadingMessageParams | no | the values for the placeholders of the message `loadingMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `loadingMessageKey`; if the message needs a value that is not here, `loadingMessage` is shown. | object |
| actions.rest[].onEventNavigateTo.loadingMessageKey | no | the i18n message key for `loadingMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `loadingMessage` is shown, so keep writing it. | string |
| actions.rest[].type | yes | type of action to execute | `rest` |
| actions.rest[].headers | yes | array of headers as strings, format 'key: value' | array |
| actions.rest[].payload | no | static payload sent with the request | object |
| actions.rest[].payloadToOverride | no | list of payload fields to override dynamically | array |
| actions.rest[].payloadToOverride[].name | yes | name of the field to override | string |
| actions.rest[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| actions.rest[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.rest[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.copy | no | copy-to-clipboard actions: copy a value the page holds, with a toast that says so. Fire one from a Button (`clickActionId`) or a Table or Listy row action (`rowActions[].actionId`); nothing is sent to the server. | array |
| actions.copy[].id | yes | unique identifier for the action | string |
| actions.copy[].type | yes | type of copy action | `copy` |
| actions.copy[].text | yes | the exact text to put on the clipboard (a manifest, a command, a URL, an id). Fill it from data like any widgetData field (widgetDataTemplate, forPath: actions.copy[0].text). On a row action it may carry `${field}` placeholders, filled from the row the action was fired on; a placeholder with no plain value (missing, or a list) copies nothing and says so, never a half-filled text. | string |
| actions.copy[].successMessage | no | what the toast says once the text is copied. Unset: "Copied to the clipboard." | string |
| actions.copy[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| actions.copy[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| actions.navigate | no | client-side navigation actions | array |
| actions.navigate[].id | yes | unique identifier for the action | string |
| actions.navigate[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.navigate[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.navigate[].path | no | the identifier of the route to navigate to | string |
| actions.navigate[].pathValueKey | no | the key of a field of the row this action is fired from whose WHOLE value is the destination: an external URL (a change request, a ticket) or a route the server built. Used in place of `path`, so a `${field}` placeholder is not read as an expression. Only an http(s) URL (opened in a new tab with `noopener noreferrer`) or an in-app route (starts with a single `/`) is followed; any other value (`javascript:`, `data:`, `//host`), an empty one, or an action fired from no row is refused with one sentence and goes nowhere. Wins over `path` when both are set. | string |
| actions.navigate[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| actions.navigate[].requireConfirmation | no | whether user confirmation is required before navigating | boolean |
| actions.navigate[].type | yes | type of navigation action | `navigate` |
| actions.openDrawer | no | actions to open side drawer components | array |
| actions.openDrawer[].id | yes | unique identifier for the drawer action | string |
| actions.openDrawer[].type | yes | type of drawer action | `openDrawer` |
| actions.openDrawer[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| actions.openDrawer[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| actions.openDrawer[].size | no | drawer size to be displayed | `default` \| `large` |
| actions.openDrawer[].title | no | title shown in the drawer header | string |
| actions.openDrawer[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.openDrawer[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.openDrawer[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| actions.openDrawer[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.openDrawer[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.openModal | no | actions to open modal dialog components | array |
| actions.openModal[].id | yes | unique identifier for the modal action | string |
| actions.openModal[].type | yes | type of modal action | `openModal` |
| actions.openModal[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| actions.openModal[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| actions.openModal[].title | no | title shown in the modal header | string |
| actions.openModal[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.openModal[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.openModal[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| actions.openModal[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.openModal[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.openModal[].customWidth | no | the custom width of the value, which should be used by setting the 'custom' value inside the 'size' property | string |
| actions.openModal[].size | no | sets the Modal size, 'default' is 520px, 'large' is 80% of the screen width, 'fullscreen' is 100% of the screen width, 'custom' should be used with the 'customWidth' property | `default` \| `large` \| `fullscreen` \| `custom` |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |

---

### Markdown

Markdown receives markdown in string format and renders it gracefully

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| align | no | the alignment of the text: `left`, `center` or `right`. Absent: the alignment it inherits | `left` \| `center` \| `right` |
| allowCopy | no | displays a copy button on top of the widget to allow copy to clipboard | boolean |
| allowDownload | no | displays a download button on top of the widget to allow download of the text | boolean |
| plain | no | shows the string as text and nothing in it is interpreted (no headings, links, images or time tokens), with line breaks kept; allowCopy and allowDownload give the exact string, unchanged, byte for byte. For a text that must be read as it is, such as a record an auditor compares with a checksum | boolean |
| downloadFileExtension | no | if 'allowDownload' is set, this property allows to set an extension for the downloaded file. Default is .txt | string |
| markdown | yes | markdown string to be displayed, GitHub-flavoured (pipe tables, strikethrough, task lists, bare URLs as links). Raw HTML is shown as text, except an `<a href="…">…</a>` anchor whose href is a quoted absolute http, https or mailto URL: it renders as a link, like `[text](url)`, and its other attributes are dropped A time in the text is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}`, `{moment:…}` ("4 Nov, 11:10") or `{date:…}`; inside `code` it is shown as written; a copy or download of the whole text carries every token as its words, code included. Never a time formatted in jq: it is in UTC, and an age is frozen in snowplow's cache. | string |
| markdownParams | no | the values for the placeholders of the message `markdownKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `markdownKey`; if the message needs a value that is not here, `markdown` is shown. | object |
| markdownKey | no | the i18n message key for `markdown`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `markdown` is shown, so keep writing it. | string |
| tone | no | `secondary`: the text in the secondary text colour at the small size, as a muted line (links keep the link colour). Absent: the body text colour and size | `secondary` |


[Examples](../src/examples/widgets/Markdown/Markdown.example.yaml)

---

### Menu

antd Menu — navigation. `items` are inline nav entries: a `label`+`path` makes a visible sidebar entry and a route; a label-less item is a route-only (hidden) route. Content resolves by resourceRefId or the flexes/page-<slug> convention.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| mode | no | antd Menu mode (default inline) | `vertical` \| `horizontal` \| `inline` |
| theme | no | antd Menu theme | `light` \| `dark` |
| allowedResources | yes | the list of resources that are allowed to be children of this widget or referenced by it | array |
| items | yes | navigation entries (inline nav data); each references its content widget by resourceRefId or resolves via the path → flexes/page-<slug> convention. A label-less item registers a route with no sidebar entry. | array |
| items[].path | no | route path; '{param}' segments become :param and reach the content widget via ?extras. A label-less item registers a route with NO sidebar entry (hidden — e.g. detail/create/search). | string |
| items[].label | no | menu entry label; omit for a route-only (hidden) item | string |
| items[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| items[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| items[].icon | no | FontAwesome icon name shown beside the label (e.g. 'fa-inbox') | string |
| items[].order | no | sort weight for the entry | integer |
| items[].resourceRefId | no | id of the content widget (resolved via resourcesRefs, RBAC-aware). Optional — omit to use the path → flexes/page-<slug> convention. | string |
| items[].page | no | convention page-slug override → content is flexes/page-<slug>; set this for templated paths to avoid list-vs-detail collisions. | string |
| items[].namespace | no | the namespace the page lives in, used when its address comes from the flexes/page-<slug> convention; omit for the portal's own namespace. A resourceRefId that resolved wins over it | string |
| items[].home | no | the page `/` opens, when it is allowed to the viewer (a page's krateo.io/nav-home). THE LANDING RULE, over this one resolved Menu: take the items that register a route (a `path`, and not `linkOnly`) in `order` (a stable sort, as the routes are registered), and call one ALLOWED when it has no resourceRefId, or its resourceRefId names a ref that is present in the resolved resourcesRefs (a ref snowplow answered `allowed: false` is dropped before the Menu sees it), or snowplow reported the ref failed (`failedRefs`: not checked, so not denied); and when no ref was checked or denied at all, every item is allowed. `/` opens the first allowed item with `home: true`; if there is none, the first allowed route item; if no route item is allowed, the first route item. Label-less (route-only) items count like any other route item. Several items with `home: true` are not an error: the first in order wins | boolean |
| items[].linkOnly | no | the entry is a link to a path another entry's route serves (a page's krateo.io/nav-link-only): it shows in the sidebar and registers no route. It has no page of its own, so no resourceRefId | boolean |
| items[].badge | no | a count drawn as a badge beside the entry's label (a page's krateo.io/nav-badge, passed through by the navigation RESTAction): how many things wait for the viewer on that page. Absent, 0 or negative draws no badge; above 99 it reads 99+. The badge is part of the entry's accessible name | integer |
| items[].group | no | sidebar section the entry belongs to (a page's krateo.io/nav-group). Consecutive entries with the same group render under one heading with this name; an entry without one has no heading | string |
| items[].groupKey | no | the i18n message key for `group`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `group` is shown, so keep writing it. | string |
| items[].groupParams | no | the values for the placeholders of the message `groupKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `groupKey`; if the message needs a value that is not here, `group` is shown. | object |
| items[].type | no | set to 'divider' to render a visual separator at this order position; no path or label needed | `divider` |

---

### PageHeader

name of the k8s Custom Resource

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| title | yes | the page title (H1). The one required field — a page header without a title is not a page header | string |
| titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| counter | no | an optional count rendered in brackets beside the title, on the title's own type step (e.g. '(397)'). Use for 'how many of these are there', never for a status | integer |
| counterLabel | no | the noun the counter counts, rendered inside the same brackets (e.g. '23 blueprints'). Use it when WHAT is being counted changes — a bare '(23)' beside a filtered catalog does not say 23 of what | string |
| counterLabelParams | no | the values for the placeholders of the message `counterLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `counterLabelKey`; if the message needs a value that is not here, `counterLabel` is shown. | object |
| counterLabelKey | no | the i18n message key for `counterLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `counterLabel` is shown, so keep writing it. | string |
| subtitle | no | one line of supporting context below the title. Must NOT restate the title — say it once per page. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"), e.g. "Composition · ns · created {ago:2026-11-04T10:10:27Z}". Never an age computed in jq: snowplow caches the rendered text with `now` frozen. | string |
| subtitleParams | no | the values for the placeholders of the message `subtitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `subtitleKey`; if the message needs a value that is not here, `subtitle` is shown. | object |
| subtitleKey | no | the i18n message key for `subtitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `subtitle` is shown, so keep writing it. | string |
| subtitleLinks | no | links drawn inside the subtitle text, where it names them. Each entry's `token` is a placeholder written in the subtitle as `{<token>}` (e.g. "Composition · {namespace} · created 3 weeks ago"); the page writes the link there, in the subtitle's own line. With `subtitleKey`, pass the placeholder through as a param so the catalog message can place it: `subtitleParams: {"namespace": "{namespace}"}`. A placeholder with no entry is left as written; an entry whose placeholder is not in the text is not drawn. | array |
| subtitleLinks[].token | yes | the placeholder name used in the subtitle as `{<token>}`; letters, digits, `-` and `_`. | string |
| subtitleLinks[].label | yes | the link's text | string |
| subtitleLinks[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| subtitleLinks[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| subtitleLinks[].href | yes | where the link goes: a path of this portal (`/compositions?namespace=acme`) opens in the same tab through the router; anything else opens in a new tab. | string |
| tagsPlacement | no | where `tags` are drawn. title (default): on the title line, beside the title. below: on a row of their own under the subtitle (under the title when there is none), left-aligned with the text. `note` stays on the title line. | `title` \| `below` |
| tags | no | status pills on the title line, vertically centred with it | array |
| tags[].label | yes | the pill text. Required: a colour with no label carries meaning by colour alone, which a screen reader and a colourblind reader both miss | string |
| tags[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| tags[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| tags[].placement | no | where THIS pill is drawn: title (on the title line, beside the title), belowTitle (on a line of its own under the title) or belowSubtitle (on a row under the subtitle). Omitted, the header's `tagsPlacement` decides (title, or belowSubtitle for `below`). Pills with the same place share one row, in order. | `title` \| `belowTitle` \| `belowSubtitle` |
| tags[].color | no | a palette colour NAME (resolved through the shared palette, never an antd preset or a hex) | `success` \| `warning` \| `error` \| `info` \| `primary` \| `gray` \| `faint` \| `green` \| `orange` \| `red` \| `blue` \| `violet` \| `cyan` \| `magenta` \| `olive` \| `slate` \| `gold` \| `amber` \| `teal` \| `darkBlue` |
| note | no | a quiet line of muted text after the pills on the title line, e.g. "about the previous version · updating": what the pills say is true but about to change. Absent or empty text, nothing is drawn | object |
| note.text | yes | the note, in plain words; an empty string draws nothing | string |
| note.textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| note.textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| note.tooltip | no | the longer explanation shown on hover and focus | string |
| note.tooltipParams | no | the values for the placeholders of the message `tooltipKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tooltipKey`; if the message needs a value that is not here, `tooltip` is shown. | object |
| note.tooltipKey | no | the i18n message key for `tooltip`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tooltip` is shown, so keep writing it. | string |
| progress | no | something on this page is in progress (an analysis, a check): one line under the title saying since when, with the time waited ticking in the browser while `live` is true ("Re-analysis since 21 Nov, 12:54 · 12 minutes"). No ETA. The page itself updates when the state changes; this line only keeps the wait visible. null means no progress line: a RESTAction that has nothing in progress sends null, because a widgetDataTemplate cannot leave the path unset (snowplow writes "" for no output) and the CRD must admit what it then writes. | object | null |
| allowedResources | no | the list of resources that are allowed to be children of this widget or referenced by it | array |
| items | no | the page's actions, rendered on ONE row on the right edge, vertically centred on the title and subtitle together (level with the title when there is no subtitle); never stacked (design rule P26). At most one should be `type: primary` | array |
| items[].resourceRefId | yes | Handle of the child to render here, matching an `id` in spec.resourcesRefs. | string |


[Examples](../src/examples/widgets/PageHeader/PageHeader.example.yaml)

---

### Paragraph

Paragraph is a simple component used to display a block of text

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| detailsLabel | no | the text of the button that opens `detailsItems`. Omit it for "Details". | string |
| detailsLabelKey | no | the i18n message key for `detailsLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `detailsLabel` is shown, so keep writing it. | string |
| detailsLabelParams | no | the values for the placeholders of the message `detailsLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `detailsLabelKey`; if the message needs a value that is not here, `detailsLabel` is shown. | object |
| detailsItems | no | a "Details" disclosure under the text, holding a list: closed until opened, reached and toggled by keyboard. Each item is a line of text, and a link when it has an `href`. Use it for the long tail a sentence points at (the resources that have no health signal) and not for the sentence itself. Omit it for no disclosure. | array |
| detailsItems[].text | yes | the item's text | string |
| detailsItems[].textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| detailsItems[].textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| detailsItems[].href | no | where the item goes: a path of this portal opens in the same tab through the router; anything else opens in a new tab. Omit it for plain text. | string |
| text | yes | the content of the paragraph (the antd Typography children, as text). A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"). Never a time formatted in jq: it is in UTC, and an age is frozen in snowplow's cache. | string |
| textParams | no | the values for the placeholders of the message `textKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `textKey`; if the message needs a value that is not here, `text` is shown. | object |
| textKey | no | the i18n message key for `text`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `text` is shown, so keep writing it. | string |
| level | no | when set, render as an antd Typography.Title heading of this level (h1-h5) instead of a body paragraph | `1` \| `2` \| `3` \| `4` \| `5` |
| type | no | antd Typography type | `secondary` \| `success` \| `warning` \| `danger` |
| variant | no | render style variant. eyebrow renders a small uppercase mono section caption (IBM Plex Mono letter-spaced muted) for page-header / panel eyebrows | `eyebrow` |
| size | no | the text size. Absent: the size the widget has always had (the body size, and the small size of a `type: secondary` line). `small` is the smaller size for a note, a hint, a footnote or a "show more" line under the main text, on any Paragraph | `small` |
| strong | no | antd Typography strong | boolean |
| italic | no | antd Typography italic | boolean |
| underline | no | antd Typography underline | boolean |
| delete | no | antd Typography delete (strikethrough) | boolean |
| code | no | antd Typography code | boolean |
| mark | no | antd Typography mark (highlight) | boolean |
| disabled | no | antd Typography disabled | boolean |
| copyable | no | antd Typography copyable | boolean |
| ellipsis | no | antd Typography ellipsis | boolean |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |


[Examples](../src/examples/widgets/Paragraph/Paragraph.example.yaml)

---

### PieChart

PieChart wraps the @ant-design/charts Pie component (AntV G2). It mirrors that library's data + field-mapping API.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| data | yes | chart data records (G2 `data`) | array |
| angleField | yes | field mapped to the slice value / angle (G2 `angleField`) | string |
| colorField | yes | field mapped to color / category (G2 `colorField`) | string |
| colorMap | no | map each colorField category to a Krateo palette color name (e.g. {"Healthy":"green","Failed":"red"}); sets the G2 color scale domain/range for semantic slice colors | object |
| innerRadius | no | donut hole as a percentage of the radius, 0-100 (maps to antd Pie `innerRadius` ÷ 100); omit for a full pie | integer |
| legend | no | show the legend; false hides it (G2 `legend`). When shown it is rendered centered, positioned per legendPosition (default below the chart). | boolean |
| legendPosition | no | where the legend sits relative to the chart (G2 legend position). Default bottom; right stacks it beside the donut (status-breakdown layout) | `bottom` \| `right` \| `top` \| `left` |
| legendLabels | no | the text the legend shows for each category, in the viewer's language: the legend otherwise lists the `colorField` values as the data carries them ("Healthy"), which a chart's data cannot translate. A category with no entry is listed as it is. The data and `colorMap` keep naming the category by its own value. | array |
| legendLabels[].value | yes | the `colorField` value this entry words, as the data carries it | string |
| legendLabels[].label | yes | the text the legend shows for it | string |
| legendLabels[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| legendLabels[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| label | no | per-slice label config passed through to G2 (e.g. {"text":"count","position":"inside"}); omit for no slice labels | object |
| annotations | no | G2 annotations passed through (e.g. a donut center `text` annotation positioned at x/y 50%) | array |
| title | no | chart title (G2 `title`) | string |
| titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| height | no | fixed height in px (G2 `height`); omit to autofit | integer |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |


[Examples](../src/examples/widgets/PieChart/PieChart.example.yaml)

---

### Progress

Progress displays the completion status of an operation as a line, circle or dashboard gauge

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| percent | no | the completion percentage (0-100). Give `percent` or `segments`; with `segments` it is ignored. | integer |
| type | no | the visual type of the progress indicator | `line` \| `circle` \| `dashboard` |
| status | no | the status of the progress indicator | `success` \| `exception` \| `normal` \| `active` |
| strokeColor | no | the colour of the progress stroke: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode | `success` \| `warning` \| `error` \| `info` \| `primary` \| `gray` \| `faint` \| `green` \| `orange` \| `red` \| `blue` \| `violet` \| `cyan` \| `magenta` \| `olive` \| `slate` \| `gold` \| `amber` \| `teal` \| `darkBlue` |
| showInfo | no | whether to display the progress value text | boolean |
| size | no | the size of the progress indicator | `default` \| `small` |
| steps | no | render the progress as a discrete number of steps | integer |
| segments | no | a line drawn in parts, each its own colour, for a whole made of states ("6 Ready · 1 Converging"): the bar is one track and each segment fills `percent` of it, in order, in its `color`, with a legend under the bar, left-aligned, one entry per segment (a dot in the segment's colour and its `label`, which is the words, so colour is never the only signal). The segments' percents add up to at most 100; a sum above 100 is cut at the end of the track. Give `percent` or `segments` (one of the two is required); with both, `segments` wins and `percent`, `type`, `steps` and `status` draw nothing; `label` and `description` still show. | array |
| segments[].percent | yes | the share of the track this segment fills (0-100) | number |
| segments[].color | yes | the segment's colour: a palette colour NAME (src/schemas/color.schema.json), resolved for the light or dark mode | `success` \| `warning` \| `error` \| `info` \| `primary` \| `gray` \| `faint` \| `green` \| `orange` \| `red` \| `blue` \| `violet` \| `cyan` \| `magenta` \| `olive` \| `slate` \| `gold` \| `amber` \| `teal` \| `darkBlue` |
| segments[].label | yes | the legend entry's words, e.g. "6 Ready" | string |
| segments[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| segments[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| label | no | optional primary readout rendered below the indicator, tinted in the strokeColor (e.g. a circle gauge's "Healthy · 100% converged" headline) | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| description | no | optional secondary readout (muted graphite) rendered under `label` (e.g. "all conditions True") | string |
| descriptionParams | no | the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown. | object |
| descriptionKey | no | the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it. | string |


[Examples](../src/examples/widgets/Progress/Progress.example.yaml)

---

### QRCode

QRCode renders a scannable QR code for a value

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| value | yes | the encoded value | string |
| size | no | the size in pixels | integer |
| bordered | no | whether to draw a border | boolean |


[Examples](../src/examples/widgets/QRCode/QRCode.example.yaml)

---

### Radio

Radio is a form-control widget wrapping Ant Design Radio.Group. It renders inside a Form widget's context and binds its value by `name`.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| name | yes | form field key — antd Form.Item `name` | string |
| label | no | antd Form.Item `label` | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| required | no | add a required validation rule | boolean |
| defaultValue | no | antd Form.Item `initialValue` | string |
| options | yes | antd Radio.Group `options` | array |
| options[].label | no | option label (defaults to value) | string |
| options[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| options[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| options[].description | no | what choosing this option means, under its label. Any option with a `description` or a `warning` turns the group into radio cards | string |
| options[].descriptionKey | no | the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it. | string |
| options[].descriptionParams | no | the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown. | object |
| options[].warning | no | what choosing this option puts at risk, under its description, in the warning colour. Any option with a `description` or a `warning` turns the group into radio cards | string |
| options[].warningKey | no | the i18n message key for `warning`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `warning` is shown, so keep writing it. | string |
| options[].warningParams | no | the values for the placeholders of the message `warningKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `warningKey`; if the message needs a value that is not here, `warning` is shown. | object |
| options[].value | yes | option value | string |
| options[].disabled | no | antd option `disabled` | boolean |
| optionType | no | antd Radio.Group `optionType` | `default` \| `button` |
| buttonStyle | no | antd Radio.Group `buttonStyle` | `outline` \| `solid` |
| size | no | antd Radio.Group `size` | `small` \| `middle` \| `large` |
| disabled | no | antd Radio.Group `disabled` | boolean |


[Examples](../src/examples/widgets/Radio/Radio.example.yaml)

---

### RangePicker

RangePicker wraps Ant Design DatePicker.RangePicker as a standalone URL-bound filter (NOT a Form control). The selected [start, end] window is written to the `from`/`to` query params (epoch seconds) plus `range=custom`, so a data source can time-window server-side via request extras. Clearing removes those params.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| placeholder | no | antd RangePicker `placeholder` ([start, end]) | array |
| format | no | antd RangePicker `format` (display format) | string |
| size | no | antd RangePicker `size` | `small` \| `middle` \| `large` |
| allowClear | no | antd RangePicker `allowClear` | boolean |
| disabled | no | antd RangePicker `disabled` | boolean |
| queryParamFrom | no | optional, with `queryParamTo`: the query parameter that holds the start of the window, e.g. `costFrom`. Set both and the picker reads and writes THESE two parameters instead of `from`, `to` and `range`: each is an RFC 3339 time (`2026-12-01T00:00:00+01:00`), the start at the beginning of the first chosen day and the end at the last second of the last, in the viewer's time zone, so a data source reads the window from the page's query. A value that is not a time shows an empty picker; clearing removes the two parameters. Unset, or with only one of the two set, the picker keeps writing `from` and `to` (epoch seconds) and `range=custom`. | string |
| queryParamTo | no | optional, with `queryParamFrom`: the query parameter that holds the end of the window, e.g. `costTo`. See `queryParamFrom`. | string |

---

### Result

Result shows the outcome of an operation with a status icon

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| status | no | the result status | `success` \| `error` \| `info` \| `warning` |
| title | no | the result title | string |
| titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| subTitle | no | the result detail text | string |
| subTitleParams | no | the values for the placeholders of the message `subTitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `subTitleKey`; if the message needs a value that is not here, `subTitle` is shown. | object |
| subTitleKey | no | the i18n message key for `subTitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `subTitle` is shown, so keep writing it. | string |


[Examples](../src/examples/widgets/Result/Result.example.yaml)

---

### Row

name of the k8s Custom Resource

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| allowedResources | yes | the list of resources that are allowed to be children of this widget or referenced by it | array |
| alignment | no | vertical alignment of items in the row (antd Row `align`). Default is 'stretch' (columns fill the row height so sibling cards stay equal-height when one wraps); set 'top'/'middle'/'bottom' to opt out | `top` \| `middle` \| `bottom` \| `stretch` |
| items | yes | the items of the row | array |
| items[].resourceRefId | yes | Handle of the child to render here, matching an `id` in spec.resourcesRefs. | string |
| items[].size | no | the number of cells that the item will occupy, from 0 (not displayed) to 24 (occupies all space) | integer |
| items[].xs | no | antd Col xs span — responsive override of `size` at narrow widths / a shrunk content column (e.g. when the Autopilot rail is open) | integer |
| items[].sm | no | antd Col sm span | integer |
| items[].md | no | antd Col md span | integer |
| items[].lg | no | antd Col lg span | integer |
| items[].xl | no | antd Col xl span | integer |
| items[].xxl | no | antd Col xxl span | integer |
| items[].alignment | no | Krateo-only: horizontal alignment of the widget inside its cell (no antd Col equivalent; applied via flex justify-content). Default is 'left' | `center` \| `left` \| `right` |
| items[].showFrom | no | An ISO (RFC 3339) time. The child is shown from this instant on and not before, judged by the browser's clock, so it changes with the page open and is right however long the page was cached. Set both showFrom and showUntil for a window. A value that does not parse is ignored (the child stays). | string |
| items[].showUntil | no | An ISO (RFC 3339) time. The child is shown until this instant and not after, judged by the browser's clock, so it changes with the page open and is right however long the page was cached. A value that does not parse is ignored (the child stays). | string |


[Examples](../src/examples/widgets/Row/Row.example.yaml)

---

### Segmented

Segmented renders an antd Segmented: a row of mutually exclusive choices that switches the VIEW of a page (a range: 1h / 6h / 24h; a layout: Table / Graph; a scope: Mine / All). It is standalone and URL-bound: the choice lives in a URL search param (`queryParam`), so a link names it, the back button undoes it, and data sources read it as request `extras`, as the URL-bound Select and RangePicker do. For a choice that is a form field, use Radio with `optionType: button`.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| queryParam | yes | the URL search param the choice is read from and written to (eg: `range` → `?range=6h`). Other params on the URL are kept | string |
| options | yes | the choices, in order (antd Segmented `options`) | array |
| options[].value | yes | what is written to `?<queryParam>=` | string |
| options[].label | no | the text drawn in the segment. Unset, the value; set to an empty string with an `icon`, an icon-only segment (then give it a `tooltip`, which is also its accessible name) | string |
| options[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| options[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| options[].icon | no | a font awesome icon name drawn before the label (eg: `fa-table`) | string |
| options[].tooltip | no | a tooltip on the segment (antd option `tooltip`) | string |
| options[].tooltipParams | no | the values for the placeholders of the message `tooltipKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tooltipKey`; if the message needs a value that is not here, `tooltip` is shown. | object |
| options[].tooltipKey | no | the i18n message key for `tooltip`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tooltip` is shown, so keep writing it. | string |
| options[].disabled | no | show the segment but do not let it be chosen (antd option `disabled`) | boolean |
| defaultValue | no | the choice shown while the URL has no `?<queryParam>=`. Choosing it removes the param, so the page's plain address stays its default. Unset, the first option | string |
| ariaLabel | no | what the group of choices is, for a screen reader (eg: `Time range`): the segments name the options, not the question | string |
| ariaLabelParams | no | the values for the placeholders of the message `ariaLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `ariaLabelKey`; if the message needs a value that is not here, `ariaLabel` is shown. | object |
| ariaLabelKey | no | the i18n message key for `ariaLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `ariaLabel` is shown, so keep writing it. | string |
| size | no | antd Segmented `size` | `small` \| `middle` \| `large` |
| shape | no | antd Segmented `shape`: `round` draws pill-shaped segments | `default` \| `round` |
| block | no | fill the container's width, the segments sharing it equally (antd Segmented `block`) | boolean |
| vertical | no | stack the segments vertically (antd Segmented `vertical`) | boolean |
| disabled | no | disable every segment (antd Segmented `disabled`) | boolean |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |


[Examples](../src/examples/widgets/Segmented/Segmented.example.yaml)

---

### Select

Select is a form-control widget wrapping Ant Design Select. It renders inside a Form widget's context and binds its value by `name`.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| name | yes | form field key — antd Form.Item `name` | string |
| label | no | antd Form.Item `label` | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| required | no | add a required validation rule | boolean |
| defaultValue | no | antd Form.Item `initialValue`. On a URL-bound Select (`queryParam`, single mode) it is the value the Select stands for while the address lacks `?<queryParam>=`: shown, and read by every widget on the page as `<queryParam>=<defaultValue>` in its extras, without being written to the address. Clearing then writes `<queryParam>=*` (all), so a cleared Select does not return to the default. | string |
| options | yes | antd Select `options` | array |
| options[].label | no | option label (defaults to value) | string |
| options[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| options[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| options[].value | yes | option value | string |
| options[].disabled | no | antd option `disabled` | boolean |
| options[].group | no | the heading this option is listed under (antd OptGroup). Options of one group are drawn together, groups in the order they first appear; options without one have no heading. One select lists every group's options alike | string |
| options[].groupParams | no | the values for the placeholders of the message `groupKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `groupKey`; if the message needs a value that is not here, `group` is shown. | object |
| options[].groupKey | no | the i18n message key for `group`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `group` is shown, so keep writing it. | string |
| options[].hint | no | what the value is called elsewhere, drawn muted at the row's end and read with the label (a tenant's namespace: "team-a", "tenant-a") | string |
| options[].hintParams | no | the values for the placeholders of the message `hintKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `hintKey`; if the message needs a value that is not here, `hint` is shown. | object |
| options[].hintKey | no | the i18n message key for `hint`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `hint` is shown, so keep writing it. | string |
| options[].count | no | how many items carry this value (a facet count), shown beside the label and read as part of the option's accessible name ("Alert, 47"). When options carry counts, the multi-select panel's master row shows their sum instead of the number of options. | integer |
| mode | no | antd Select `mode` | `multiple` \| `tags` |
| placeholder | no | antd Select `placeholder` | string |
| placeholderParams | no | the values for the placeholders of the message `placeholderKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `placeholderKey`; if the message needs a value that is not here, `placeholder` is shown. | object |
| placeholderKey | no | the i18n message key for `placeholder`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `placeholder` is shown, so keep writing it. | string |
| prefix | no | antd Select `prefix`: text drawn inside the trigger before the value, e.g. the facet name ("Kind"), so a row of filter Selects reads "Kind · All", "Repo · All". | string |
| prefixParams | no | the values for the placeholders of the message `prefixKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `prefixKey`; if the message needs a value that is not here, `prefix` is shown. | object |
| prefixKey | no | the i18n message key for `prefix`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `prefix` is shown, so keep writing it. | string |
| size | no | antd Select `size` | `small` \| `middle` \| `large` |
| disabled | no | antd Select `disabled` | boolean |
| allowClear | no | antd Select `allowClear` | boolean |
| queryParam | no | when set, the Select is STANDALONE and URL-query-bound (not a Form.Item control): its value reads from / writes to this URL search param (e.g. 'project'), flowing to server-side `extras` like RangePicker. Omit for the default Form control behavior. | string |
| summary | no | how several picked values read in the closed control, with {count} replaced ("{count} namespaces"); one reads as its label (URL-bound `mode: multiple` only). Absent, each picked value is a removable tag | string |
| summaryParams | no | the values for the placeholders of the message `summaryKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `summaryKey`; if the message needs a value that is not here, `summary` is shown. | object |
| summaryKey | no | the i18n message key for `summary`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `summary` is shown, so keep writing it. | string |
| panelFooter | no | the footnote under the multi-select panel's Clear / Apply (URL-bound `mode: multiple` only). Absent or empty, the panel draws no footnote: the page author writes the sentence, there is no default. | string |
| panelFooterParams | no | the values for the placeholders of the message `panelFooterKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `panelFooterKey`; if the message needs a value that is not here, `panelFooter` is shown. | object |
| panelFooterKey | no | the i18n message key for `panelFooter`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `panelFooter` is shown, so keep writing it. | string |


[Examples](../src/examples/widgets/Select/Select.example.yaml)

---

### Slider

Slider is a form-control widget wrapping Ant Design Slider. It renders inside a Form widget's context and binds its value by `name`. (min/max/step are integers — controller-gen rejects floats.)

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| name | yes | form field key — antd Form.Item `name` | string |
| label | no | antd Form.Item `label` | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| defaultValue | no | antd Form.Item `initialValue` | integer |
| min | no | antd Slider `min` | integer |
| max | no | antd Slider `max` | integer |
| step | no | antd Slider `step` | integer |
| disabled | no | antd Slider `disabled` | boolean |


[Examples](../src/examples/widgets/Slider/Slider.example.yaml)

---

### Splitter

Splitter divides an area into panels side by side (or stacked) that the reader resizes by dragging the bar between them; each panel holds a child widget

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| allowedResources | yes | the resource plurals this container may hold as children. Typed loosely on purpose; containment is checked by the chart lint (design rule X5) against the real widget registry. | array |
| orientation | no | antd Splitter `orientation`: `horizontal` sets the panels side by side, `vertical` stacks them. Default horizontal. | `horizontal` \| `vertical` |
| height | no | the splitter's height in pixels. A vertical splitter needs one, since its panels share it; absent, a horizontal splitter is as tall as its tallest panel. | integer |
| lazy | no | antd Splitter `lazy`: the panels take their new sizes when the bar is released, not while it is dragged. For panels whose content is costly to lay out (a large table, a chart). | boolean |
| items | yes | the panels, in order (left to right, or top to bottom). | array |
| items[].resourceRefId | yes | the identifier of the k8s custom resource drawn inside the panel | string |
| items[].defaultSize | no | antd Splitter.Panel `defaultSize`: the panel's starting size, in percent ("25%") or pixels ("240px"). Absent, the panels without one share the space left equally. | string |
| items[].min | no | antd Splitter.Panel `min`: the smallest the reader can drag the panel to, "NN%" or "NNpx". | string |
| items[].max | no | antd Splitter.Panel `max`: the largest the reader can drag the panel to, "NN%" or "NNpx". | string |
| items[].resizable | no | antd Splitter.Panel `resizable`: false fixes the panel at its size. Default true. | boolean |
| items[].collapsible | no | which edge of the panel shows a button that folds it shut: `start` (its left or top edge), `end` (its right or bottom edge), or `both`. Absent, the panel cannot be folded. | `start` \| `end` \| `both` |


[Examples](../src/examples/widgets/Splitter/Splitter.example.yaml)

---

### Statistic

Statistic highlights a single numeric value

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| title | no | the statistic label | string |
| titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| value | no | the statistic value, an integer or a string. A value that is digits is written with the group and decimal separators of the language the page is shown in (1.495 in Italian); anything with a letter in it is text and is written as it came. For a number with decimals use `numberValue` | integer | string |
| numberValue | no | the statistic value as a number with decimals (e.g. 99.9845), where `value` takes only an integer or a string. Used in place of `value` when it is set. Written with the group and decimal separators of the language the page is shown in (99,9845 in Italian), and with `precision` decimal places when that is set | number |
| format | no | when `value` is an ISO (RFC3339) time, how it is written, in the viewer's time zone with the full date ("Wed 4 November 2026, 11:10:27 (UTC+1)") on hover and focus: `age` how old ("7 weeks"), `ago` how long ago ("52 minutes ago"), `moment` a point in time ("4 Nov, 11:10"; "10 Sep 2025, 09:30" in another year), `date` the day alone ("4 Nov"). Written in the browser, so it is never stale in snowplow's cache as a jq-computed "5m ago" is. Send the ISO time, never a pre-formatted one: a value that is not a time is shown as it came. Absent: the value is shown as it came. | `age` \| `ago` \| `moment` \| `date` |
| countdownTo | no | an ISO (RFC3339) time to count down to: the statistic shows the time left, ticking in the browser ("54:12", or "1:04:12" from an hour up), and "0:00" once the time has passed. When set, `value` and `format` are ignored. Send the end time, never a pre-computed remainder: a remainder is stale in snowplow's cache. A value that is not a time is ignored and the statistic shows `value` as usual. | string |
| precision | no | the number of decimal places a numeric `value` or `numberValue` is written with (a missing place is padded with a zero, an extra one cut): 2 writes 99.9845 as 99.98, and 99.9 as 99.90. Absent: the value as it came | integer |
| prefix | no | text shown before the value | string |
| prefixParams | no | the values for the placeholders of the message `prefixKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `prefixKey`; if the message needs a value that is not here, `prefix` is shown. | object |
| prefixKey | no | the i18n message key for `prefix`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `prefix` is shown, so keep writing it. | string |
| suffix | no | text shown after the value | string |
| suffixParams | no | the values for the placeholders of the message `suffixKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `suffixKey`; if the message needs a value that is not here, `suffix` is shown. | object |
| suffixKey | no | the i18n message key for `suffix`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `suffix` is shown, so keep writing it. | string |
| valueStyle | no | antd Statistic `valueStyle` — inline style for the numeral, primarily `color` for a semantic value (e.g. Healthy=cyan, Failed=crimson). Accepts a CSS color incl. theme vars like var(--cyan-color). | object |
| valueStyle.color | no | CSS color (hex or var(--token)) | string |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |


[Examples](../src/examples/widgets/Statistic/Statistic.example.yaml)

---

### Steps

Steps displays a sequence of numbered steps that guide the user through a process

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| allowedResources | no | the resource plurals this container may hold as children. Typed loosely on purpose — the per-widget enums drifted and enforced nothing; containment is checked by the chart lint (design rule X5) against the real widget registry. | array |
| current | no | the index of the current step (0-based). Items whose own `status` is `wait` on every step give a list with nothing now | integer |
| resultCurrent | no | the step to show as current (0-based) while a Form on the same page shows its Result (the outcome that replaces the form after a submit: `submitPost.results`). Not an antd prop: a wizard's header and its Form are separate widgets, and this is how the header follows the outcome ("Check your inbox" is step 2). A Result wins over a Review. Unset, `current` never changes. | integer |
| reviewCurrent | no | the step to show as current (0-based) while a Form on the same page shows its Review step (`reviewBeforeSubmit`). Not an antd prop: a wizard's header and its Form are separate widgets, and this is how the header follows the review. Unset, `current` never changes. | integer |
| items | yes | the steps to display | array |
| items[].title | yes | the title of the step. A time in it is a token the browser writes, in the viewer's language and time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}`, `{age:…}` ("4 days"), `{moment:…}` or `{date:…}` ("4 Nov"). Never a time formatted in jq. | string |
| items[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| items[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| items[].eyebrow | no | a text that replaces `Step N` above the title (a time, say), followed by `who` and the state as usual | string |
| items[].eyebrowParams | no | the values for the placeholders of the message `eyebrowKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `eyebrowKey`; if the message needs a value that is not here, `eyebrow` is shown. | object |
| items[].eyebrowKey | no | the i18n message key for `eyebrow`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `eyebrow` is shown, so keep writing it. | string |
| items[].description | no | the description of the step. A time in it is a token the browser writes, in the viewer's language and time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}`, `{age:…}` ("4 days"), `{moment:…}` or `{date:…}` ("4 Nov"). Never a time formatted in jq. | string |
| items[].descriptionParams | no | the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown. | object |
| items[].descriptionKey | no | the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it. | string |
| items[].subTitle | no | the subtitle of the step | string |
| items[].subTitleParams | no | the values for the placeholders of the message `subTitleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `subTitleKey`; if the message needs a value that is not here, `subTitle` is shown. | object |
| items[].subTitleKey | no | the i18n message key for `subTitle`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `subTitle` is shown, so keep writing it. | string |
| items[].status | no | the status of this step: `finish` (green bar and a tick), `process` (now), `error` (failed, red bar) or `wait` (not started). Wins over what `current` says; `wait` on every item gives a list with no step now. | `wait` \| `process` \| `finish` \| `error` |
| items[].time | no | a time written after the step's description, in the viewer's time zone, with the full date on hover and focus: `Last heard` + `3 minutes ago`. The browser writes it, so it stays true while the page is open; never a time formatted in jq (it is in UTC, and snowplow caches the rendered text with `now` frozen). With no description it stands alone. | object |
| items[].time.value | yes | the instant, an ISO 8601 timestamp (`2026-11-04T10:10:27Z`). One that does not parse is written as it is. | string |
| items[].time.format | no | how it reads: `ago` ("3 weeks ago", the default), `age` ("3 weeks"), `moment` ("4 Nov, 11:10") or `date` ("4 Nov"). | `ago` \| `age` \| `moment` \| `date` |
| items[].icon | no | a font awesome icon name for the step. Accepted so that released charts keep validating; it has no effect any more (every Steps draws the bars). | string |
| items[].resourceRefId | no | optional id of a widget to render inline below this step's description (e.g. an action button for the active step) | string |
| items[].link | no | a link drawn under this step's description, to another page: on a finished step of a wizard, the way back to it (e.g. "Change blueprint" on step 1 of Create composition). An SPA navigation; the step itself stays unclickable. | object |
| items[].link.label | yes | the link's text | string |
| items[].link.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| items[].link.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| items[].link.navigateTo | yes | the portal path the link opens, e.g. /compositions/new | string |
| items[].who | no | who acts in this step ("You", "The platform"), written between the step's number and its state: `Step 2 · You · Now`. Left out when the page does not say. The widget writes the number, "Now", the tick and "Failed" itself, in the viewer's language. | string |
| items[].whoKey | no | the i18n message key for `who`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `who` is shown, so keep writing it. | string |
| items[].whoParams | no | the values for the placeholders of the message `whoKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `whoKey`; if the message needs a value that is not here, `who` is shown. | object |
| orientation | no | the direction of the steps: `horizontal` (across) or `vertical` (down, the bar on the left). Unset, the widget decides from the room its own container has: across when every step fits, down when it does not or when a step carries details of more than a line (a message, a script, a log). `vertical` is always down; `horizontal` is across while there is room, and a container too narrow for it does what `narrow` says. | `horizontal` \| `vertical` |
| size | no | the size of the steps. Accepted so that released charts keep validating; it has no effect any more (every Steps draws the bars). | `default` \| `small` |
| status | no | the status of the current step (`error` marks it failed) | `wait` \| `process` \| `finish` \| `error` |
| titlePlacement | no | where the title is placed. Accepted so that released charts keep validating; it has no effect any more (every Steps draws the bars). | `horizontal` \| `vertical` |
| type | no | the visual type of the steps. Accepted so that released charts keep validating; it has no effect any more (every Steps draws the bars). | `default` \| `navigation` \| `inline` |
| variant | no | Krateo's own look, not an antd prop. Accepted so that released charts keep validating; it has no effect any more (every Steps draws the bars). | `bars` |
| narrow | no | what a container too narrow for the steps across does (the widget's own container is measured, not the screen). `down` (default): the steps go down the page; when none of them has a description, a time, a link or a widget, they are one line of thin bars with `Step 1 of 3 · title` under it. (Steps that are only titles, with no `who` or `eyebrow` either, are drawn as the thin form at any width where the titles fit: one row of 4px bars, each title under its own.) `current`: one line of thin bars and the text of the current step only (a wizard on a phone). A list with no step now always goes down. | `down` \| `current` |
| percent | no | how far the step in progress is, 0 to 100 (antd's `percent`: the progress of the current step). In the thin form (steps that are only titles) its bar fills by that share, and a screen reader hears it as `40% done`; without it the bar of the step in progress is full, in the current colour. The other looks do not draw it. | number |


[Examples](../src/examples/widgets/Steps/Steps.example.yaml)

---

### Switch

Switch is a form-control widget wrapping Ant Design Switch. It renders inside a Form widget's context and binds its boolean value by `name`.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| name | yes | form field key — antd Form.Item `name` | string |
| label | no | antd Form.Item `label` | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| defaultChecked | no | initial checked state — antd Form.Item `initialValue` | boolean |
| disabled | no | antd Switch `disabled` | boolean |
| size | no | antd Switch `size` | `default` \| `small` |
| checkedChildren | no | antd Switch `checkedChildren` (on-state label) | string |
| checkedChildrenParams | no | the values for the placeholders of the message `checkedChildrenKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `checkedChildrenKey`; if the message needs a value that is not here, `checkedChildren` is shown. | object |
| checkedChildrenKey | no | the i18n message key for `checkedChildren`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `checkedChildren` is shown, so keep writing it. | string |
| unCheckedChildren | no | antd Switch `unCheckedChildren` (off-state label) | string |
| unCheckedChildrenParams | no | the values for the placeholders of the message `unCheckedChildrenKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `unCheckedChildrenKey`; if the message needs a value that is not here, `unCheckedChildren` is shown. | object |
| unCheckedChildrenKey | no | the i18n message key for `unCheckedChildren`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `unCheckedChildren` is shown, so keep writing it. | string |


[Examples](../src/examples/widgets/Switch/Switch.example.yaml)

---

### Table

Table displays structured data with customizable columns and pagination

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| allowedResources | yes | the list of resources that are allowed to be children of this widget or referenced by it | array |
| columns | yes | configuration of the table's columns | array |
| columns[].color | no | the color of the value (or the icon) to be represented. These are KRATEO PALETTE names resolved through the shared palette — not antd presets. The same name on a Button takes antd's vocabulary instead and renders a different shade. | `success` \| `warning` \| `error` \| `info` \| `primary` \| `gray` \| `faint` \| `green` \| `orange` \| `red` \| `blue` \| `violet` \| `cyan` \| `magenta` \| `olive` \| `slate` \| `gold` \| `amber` \| `teal` \| `darkBlue` |
| columns[].title | yes | column header label | string |
| columns[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| columns[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| columns[].sortKey | no | optional: makes this column sort on the SERVER. A header click (ascending, descending, off) writes the URL query `sort=<sortKey>` and `order=asc|desc` (both removed when sorting is turned off), which reach the data source as `extras.sort` and `extras.order`; the RESTAction orders the rows and the pager returns to page 1, so the order holds across every page rather than inside the one on screen. The Table does not sort those rows itself, and the header shows the order the URL names. Without `sortKey` the column keeps the sort it has always had, over the rows on the page; a server sort and a page sort are never active together. One server-sorted order per page: a second Table with `sortKey` on the same page reads the same `sort` and `order`, so the two would sort together. | string |
| columns[].sortable | no | optional: `false` takes this column out of sorting: its header has no sort control and a click on it sorts nothing, over the rows on the page or on the server (with `sortKey`, `sortable: false` wins). Unset or `true`: the column sorts as it always has, over the rows on the page (or on the server with `sortKey`). For a column whose rows have no order worth reading (a free-text note, a row of actions). | boolean |
| columns[].valueKey | yes | key used to extract the value from row data | string |
| columns[].width | no | antd Table column width — a pixel number, or any CSS length string. Mirrors antd ColumnType.width. Optional: omitted, antd sizes the column as it does today. | integer | string |
| columns[].fixed | no | optional: pin the column to that edge while the table scrolls sideways (antd's column `fixed`), so the column that names the row stays in view; an edge shadow appears on it, only while columns lie beyond it, as the cue that the table scrolls. It has no effect while the table does not scroll sideways. With `sizeToContent` the column is pinned at its measured width; with `minWidth` and an ellipsis the column keeps its floor and still truncates; in a long list that draws only the rows on screen it works the same. Several columns may be pinned to one edge, and the actions column of `rowActions` stays pinned to the right as before. Unset: the column scrolls with the others. | `left` \| `right` |
| columns[].wrap | no | optional: the cells of this column run onto more lines instead of ending in an ellipsis, whatever the table's `fitContent` says, for a column whose text is what the reader needs (a capability name on a phone). The column keeps its `minWidth` and takes its share of the width like any text column; its rows grow in height. With `sizeToContent` the column wraps and is not measured (wrap wins, as a column that wraps has no one natural width); with `fixed` it is pinned as usual; with an ellipsis column beside it that one still truncates. A pill (a tag) keeps its own single line. Not in a long list that draws only the rows on screen, whose rows stay one line high: there the column truncates as before. Unset or false: the column is as before. | boolean |
| columns[].minWidth | no | antd Table column minWidth in px. Mirrors antd ColumnType.minWidth. Usually the better lever under fitContent: a fixed width re-creates the overflow it was meant to fix, while a floor keeps a column readable and lets the others flex. | integer |
| columns[].sizeToContent | no | optional: size the column to its widest content, header included, in the viewer's language, instead of a fixed width that has to fit the widest language (a column of pills is wider in Italian than in English). The cells and the header of the column stay on one line, and the width is MEASURED from them once the texts are in the viewer's language: again when the language changes, when the rows or the columns change. A table that truncates (`fitContent`, or a long list) stays fixed-layout, so an ellipsis column beside it still shortens its text and shares what is left. In a long list that draws only the rows on screen, the width is measured from the header and the rows drawn so far and only grows while scrolling, so the columns do not move as rows come and go; it starts again on a new language, a new set of columns or a new set of rows (a filter, a sort, a page). A column with a `width` of its own keeps it (`width` wins); `minWidth` stays the floor. Unset or false: the column is sized as before. | boolean |
| columns[].numberFormat | no | optional, for a column of number or integer cells: `grouped` writes each value with the viewer's thousands separators in the portal's active language (88334 reads "88,334" in English and "88.334" in Italian); decimals are not changed. Only the rendering changes: the column still sorts on the numeric value and an export carries the raw number. Unset, a whole number is shown exactly as sent, as a port (8080), a year (2026) or a replica count should be. A number WITH decimals, and a `decimal` cell made of digits, always take the viewer's decimal mark (1.5 reads "1,5" in Italian), with every digit kept; `grouped` adds the thousands mark. | `grouped` |
| columns[].timeZoneToggle | no | optional, for a column of time cells (a string cell with a time `format`: moment or date): the header carries a small button that switches the column's times between the viewer's own time zone (the default) and UTC, and says which one it shows now. It is a real button, reachable by keyboard, and does not sort the column. The full date on hover and focus follows the zone. Age and ago forms do not depend on the zone and read the same. Unset, no button and the cells are in the viewer's zone. | boolean |
| columns[].dimEmpty | no | optional: draw a cell of this column that holds no value (empty, the placeholders "-", "—", "n/a" and "null", an empty list, a `conditions` list with no entry) in the muted ink, and the column's header muted too when no row holds a value in it, so a column of mostly nothing recedes. Gauges, meters, spans, icons and embedded widgets are drawn from other fields and are never dimmed. Unset, every cell is drawn as it is. | boolean |
| columns[].rulerStart | no | optional, for a column of `span` cells (a waterfall): the label at the start of the bars' scale, e.g. "0". With `rulerEnd`, the header shows the two labels at the ends of the bars' track, as written (not upper-cased), instead of the title; the title stays the column's name for assistive tech. A column with a ruler has no sorter. | string |
| columns[].rulerEnd | no | optional, for a column of `span` cells (a waterfall): the label at the end of the bars' scale, the length that 100% stands for, e.g. "5.81 s". See `rulerStart`. | string |
| dataSource | no | antd Table dataSource — the table rows (renamed from `data`; `data` still accepted for back-compat) | array |
| pagination | no | antd Table pagination config (subproperties mirror antd). | object |
| pagination.pageSize | no | number of rows per page | integer |
| pagination.defaultPageSize | no | default page size | integer |
| pagination.total | no | server-side pagination: the TOTAL row count across all pages (the widget's `dataSource` holds only the current page/window). Set by the widgetDataTemplate from the full list length so the pager renders the correct number of pages. When present, the Table uses controlled server-side pagination (each page fetched on demand) instead of client-side slicing of dataSource. | integer |
| pagination.current | no | server-side pagination: the 1-based current page (controlled). Usually driven by the request `page` param, not the CR. | integer |
| pagination.hideOnSinglePage | no | hide the pager when there is a single page | boolean |
| pagination.simple | no | use the simple pager | boolean |
| pagination.position | no | pager position(s) | array |
| bordered | no | antd Table bordered | boolean |
| fitContent | no | Fit columns to the container instead of horizontal-scrolling: a wide cell ellipsis-truncates (full text on hover) rather than pushing a scrollbar. Ignored for virtualized (very large) tables. | boolean |
| resizableColumns | no | Whether the reader can resize the columns by dragging the right edge of a header (or with the arrow keys on its handle). On when omitted; set false to keep the columns at the widths the table lays out. Widths a reader set are remembered per viewer in the browser, and ignored while this is false. | boolean |
| emptyText | no | the sentence the table shows when it has no rows: why it is empty and what to do next, e.g. "Nothing here yet. Items appear once one is added.". Plain text. When omitted the table says "No rows". | string |
| emptyTextKey | no | the i18n message key for `emptyText`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `emptyText` is shown, so keep writing it. | string |
| emptyTextParams | no | the values for the placeholders of the message `emptyTextKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `emptyTextKey`; if the message needs a value that is not here, `emptyText` is shown. | object |
| exportable | no | Whether the table offers its download (Export) control. On when omitted; set false to hide the control. Use false on a table that shows personal data, so the page offers no one-click copy of it. | boolean |
| size | no | antd Table size. Defaults to 'middle' when omitted (matching Button), so an unset value has a documented, Brand-consistent density rather than antd's raw default | `large` \| `middle` \| `small` |
| prefix | no | it's the filters prefix to get right values | string |
| rowNavigateTo | no | optional route path to navigate to on row click; `{valueKey}` placeholders are filled from that row's cells (e.g. /compositions/{ns}/{name}) | string |
| rowClickActionId | no | optional: the id of an action in `actions` that a click on a row fires, with that row's values as its payload (a drawer that opens the record, a modal), and so does Enter or Space on the focused row. The row is then a keyboard-reachable control (role button, a tab stop). The `rowActions` cell keeps its own clicks and keys and never reaches the row. With `rowNavigateTo` also set, this wins. An id that `actions` does not define is reported when the row is clicked. Unset, a row does what it did. | string |
| rowActions | no | per-row action controls, rendered in a trailing column of each row as a kebab (⋯) menu or as buttons (see rowActionsDisplay) — the same field List takes as itemTemplate.rowActions. Each entry references an action id from widgetData.actions and is fired with the row's values as the action payload (customPayload): an object of each cell's valueKey to its value, so a navigate path of /x/${name} goes to that row's `name` cell. A click or key on a control never fires the row's rowNavigateTo, which keeps working everywhere else on the row. | array |
| rowActions[].actionId | yes | id of an action defined in widgetData.actions to fire when this menu item is clicked | string |
| rowActions[].label | yes | menu item label | string |
| rowActions[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| rowActions[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| rowActions[].icon | no | optional Font Awesome icon name for the menu item | string |
| rowActions[].danger | no | render the menu item in a destructive (red) style | boolean |
| rowActions[].type | no | the button's emphasis where row actions show as buttons (a List card footer, or rowActionsDisplay: buttons). Unset: the first action is primary and the rest default. Set default on the first to have no primary. Ignored in the kebab menu. | `primary` \| `default` |
| rowActions[].visibleWhenKey | no | optional: the valueKey of a cell that decides, row by row, whether this action is shown. The action is drawn on a row whose cell at this key has `stringValue` "true"; on every other row it is absent (not disabled): a cell that is missing, one with no stringValue, or any other value hides it, so a RESTAction that forgets the cell never offers an action it did not mean to. A row with no visible action has an empty trailing cell (no kebab, no buttons). The cell needs no column. Unset, the action is shown on every row, exactly as without it. | string |
| rowActions[].disabledWhenKey | no | optional: the key of a field of the row that decides, row by row, whether this action is drawn disabled: on a row where that field is the string "true" the control stays visible but cannot be used, and shows `disabledReason` (on hover and focus for buttons, under the label in the menu). Any other value, or a missing field, leaves it enabled, and the server still decides. Build the field from an access review so a person who may not act sees why. Unset, the action is never disabled. | string |
| rowActions[].disabledReason | no | why the action is disabled on a row where `disabledWhenKey` is "true", one plain sentence ("You need edit access to scale this"). Read as the control's description. Without it the control is disabled with no reason, so always set it. | string |
| rowActions[].disabledReasonKey | no | the i18n message key for `disabledReason`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `disabledReason` is shown, so keep writing it. | string |
| rowActions[].disabledReasonParams | no | the values for the placeholders of the message `disabledReasonKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `disabledReasonKey`; if the message needs a value that is not here, `disabledReason` is shown. | object |
| rowActions[].disabledReasonKeyField | no | optional: the name of a field of the row that holds a catalog message KEY for that row's reason (e.g. `notReadyReasonKey`), so each row says its own why in the viewer's language. On a row where the field is a non-empty string the action is drawn disabled and shows that message, filled with the values of `disabledReasonParamsField`, in place of `disabledReason`; `disabledReason` is still the text shown where the catalog has no entry for the key. An empty or missing field leaves the action enabled (or disabled by `disabledWhenKey`, with `disabledReason`). Unset, every row uses `disabledReason`. | string |
| rowActions[].disabledReasonParamsField | no | optional, with `disabledReasonKeyField`: the name of a field of the row holding the ICU values of that message, as an object or as the JSON text of one (a Table cell's `stringValue`), e.g. `{"crd": "redis"}`. Unset, the message is filled with no values. | string |
| rowActions[].inline | no | optional: draw this action as a visible text link beside the row's kebab instead of inside it, so the one verb people come to the row for ("Manage access") is one click away and the rest stay in the menu. Read only in the default `menu` display (the `buttons` display already shows every verb); when every action of the row is inline the kebab is not drawn. A disabled inline action shows its `disabledReason` like a button does. Unset, the action is a menu item, as before. | boolean |
| rowActions[].intent | no | optional: `agentiko` draws this action as the entry point to the Agentiko agent, exactly as the Agentiko Button widget does: the gradient fill and mark (outlined with `type: default`); with the agent not licensed, outlined with a lock and a reason a keyboard reaches, still live (its action opens the rail on the licence panel); with the agent unreachable, disabled with that reason. Point `actionId` at a navigate action whose path is the `?ask=` prompt. In the kebab the item keeps the mark or the lock beside its label and its reason under it. Unset, an ordinary action. | `agentiko` |
| rowActionsDisplay | no | how rowActions are presented: menu (a kebab (⋯) in the row's last cell, default) | buttons (antd Buttons in the row's last cell, in declared order: the first primary, the rest default, a danger entry as danger). The whole-row click (rowNavigateTo) is unchanged either way. Same field and values as List's itemTemplate.rowActionsDisplay. | `menu` \| `buttons` |
| actions | no | the actions of the widget (canonical map; see src/schemas/actions.schema.json). Referenced per-row by rowActions. | object |
| actions.rest | no | rest api call actions triggered by the widget | array |
| actions.rest[].id | yes | unique identifier for the action | string |
| actions.rest[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| actions.rest[].target | no | builds the object this action writes to from the row it was fired on, so ONE row action serves a list of mixed kinds (Pause on every row of the Compositions list). Each value is text with `${field}` placeholders of the row (a Table or Listy row action; the fields are the row's own values). Without a `resourceRefId` the target is the whole destination: give it a `verb` and the action's own `payload` (no ref is declared, so there is nothing for snowplow to filter on a placeholder). With one, the ref's verb and payload are used and only its path is replaced by the target. A row on which any placeholder has no plain value gets NO action (it is not drawn), and if one is fired anyway nothing is sent and the person is told: a write never goes to a half-built target. Confirmations (including typeToConfirm), `disabledWhenKey` and `disabledReason` work unchanged, and the write is made with the caller's own permissions. | object |
| actions.rest[].target.verb | no | the write's verb when the action names no `resourceRefId`. With a `resourceRefId` it is ignored: the ref's verb is used. | `POST` \| `PUT` \| `PATCH` \| `DELETE` |
| actions.rest[].target.apiVersion | yes | the object's apiVersion, e.g. `${apiVersion}` (`group/version`, or `v1` for the core group) | string |
| actions.rest[].target.resource | yes | the object's plural resource name, e.g. `${resource}` | string |
| actions.rest[].target.name | yes | the object's name, e.g. `${name}` | string |
| actions.rest[].target.namespace | no | the object's namespace, e.g. `${namespace}`. Leave it out for a cluster-scoped object. | string |
| actions.rest[].target.subresource | no | optional: a SUBRESOURCE of the object, e.g. `status`, so a write that must go to the subresource (approving or revoking an object by a PATCH on its `status`) reaches it. Passed to snowplow's `/call` as the `subresource` query parameter, which bypasses the cache for it. One path segment: lowercase letters, digits and `-`, starting and ending with a letter or digit (no `/`, `?`, `#` or `%`); anything else makes the target unbuildable and nothing is sent. A step-up policy that gates the write must name it `<resource>/<subresource>` (e.g. `grants/status`); one that names only `<resource>` does not cover it. Unset: no subresource, the write goes to the object as it always did. | string |
| actions.rest[].requireConfirmation | no | whether user confirmation is required before triggering the action | boolean |
| actions.rest[].confirmation | no | the words of the confirmation this action opens before it runs, written for the person deciding. It does not add a dialog: it changes the words of the one write confirmation that opens anyway (every POST, PUT, PATCH and DELETE, and a read-only action with requireConfirmation). When set, that dialog shows this title, message, optional alert and OK label, and folds its own technical facts (verb, resource, cluster, namespace and the YAML it will send) under a collapsed "What will be sent" disclosure. Without it, the dialog shows those facts as its body. Like any widgetData field it can be filled from widgetDataTemplate (forPath: actions.rest[0].confirmation). | object |
| actions.rest[].confirmation.title | yes | the dialog title: a question naming what will happen, e.g. "Uninstall my-blueprint?" | string |
| actions.rest[].confirmation.titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.rest[].confirmation.titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.rest[].confirmation.message | yes | one or two sentences under the title saying what the action does, e.g. "This removes the blueprint my-blueprint from the Platform." | string |
| actions.rest[].confirmation.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| actions.rest[].confirmation.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| actions.rest[].confirmation.alert | no | an antd Alert under the message, for what the person should know before confirming (e.g. the compositions created from a blueprint). Leave it out when there is nothing to say. | object |
| actions.rest[].confirmation.alert.type | yes | the Alert's type: warning (amber), info or error | `warning` \| `info` \| `error` |
| actions.rest[].confirmation.alert.message | yes | the Alert's text, e.g. "1 composition was created from it." | string |
| actions.rest[].confirmation.alert.messageParams | no | the values for the placeholders of the message `messageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `messageKey`; if the message needs a value that is not here, `message` is shown. | object |
| actions.rest[].confirmation.alert.messageKey | no | the i18n message key for `message`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `message` is shown, so keep writing it. | string |
| actions.rest[].confirmation.alert.items | no | the objects the Alert is about, one line each under its text | array |
| actions.rest[].confirmation.alert.items[].label | yes | the object's name | string |
| actions.rest[].confirmation.alert.items[].href | no | where the label links to; it opens in a new tab, so the confirmation stays open | string |
| actions.rest[].confirmation.alert.items[].tag | no | a short neutral tag after the label, e.g. the object's own state word (Ready, Paused) | string |
| actions.rest[].confirmation.alert.items[].tagParams | no | the values for the placeholders of the message `tagKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tagKey`; if the message needs a value that is not here, `tag` is shown. | object |
| actions.rest[].confirmation.alert.items[].tagKey | no | the i18n message key for `tag`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tag` is shown, so keep writing it. | string |
| actions.rest[].confirmation.changes | no | the form values this confirmation lists as old to new, one line each, so the person sees what a Save changes. Each entry names a field of the submitting Form and the words the person knows it by. The Form fills `from` (what the form opened with) and `to` (what is being saved) when it submits, and the dialog lists only the entries whose value changed. An action no Form submits has no form values, so lists nothing. | array |
| actions.rest[].confirmation.changes[].name | yes | the Form field's name: the key the Form collects the value under | string |
| actions.rest[].confirmation.changes[].label | yes | what the person calls the field, e.g. "Primary colour" | string |
| actions.rest[].confirmation.changes[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| actions.rest[].confirmation.changes[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| actions.rest[].confirmation.changes[].from | no | filled in by the Form, not authored: the value the form opened with; empty when the field had none | string |
| actions.rest[].confirmation.changes[].to | no | filled in by the Form, not authored: the value being saved; empty when the field is now empty | string |
| actions.rest[].confirmation.typeToConfirm | no | asks the person to type a name before the OK button is enabled, so a destructive action cannot be confirmed by habit. The dialog shows an input labelled with the name to type; OK stays disabled until the typed text equals `value` exactly (surrounding spaces are ignored, capitals count). The dialog's own words come from the catalog, not from here. `value` may contain `${field}` placeholders, filled at click time from the row the action was fired on (Table and Listy rowActions) or from the submitting Form's values, so one action serves every row; a field that holds a list is said the way a person would ("a, b and c", "a, b, c and 4 more", "none"), never as JSON; the same `${field}` placeholders work in this confirmation's title, message, alert and OK label, and in the values of its `...Params`. If a placeholder in `value` cannot be filled, the action does not run and the person is told so: the gate is never dropped. | object |
| actions.rest[].confirmation.typeToConfirm.value | yes | the exact text the person must type, e.g. the object's name, or `${name}` to take it from the clicked row | string |
| actions.rest[].confirmation.okLabel | yes | the OK button's label: the verb the action performs, e.g. "Uninstall". The button is danger-styled when the write deletes, as without a confirmation | string |
| actions.rest[].confirmation.okLabelParams | no | the values for the placeholders of the message `okLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `okLabelKey`; if the message needs a value that is not here, `okLabel` is shown. | object |
| actions.rest[].confirmation.okLabelKey | no | the i18n message key for `okLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `okLabel` is shown, so keep writing it. | string |
| actions.rest[].errorMessage | no | a message that will be displayed inside a toast in case of error | string |
| actions.rest[].errorMessageParams | no | the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown. | object |
| actions.rest[].errorMessageKey | no | the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it. | string |
| actions.rest[].errorMessageCases | no | what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change. | array |
| actions.rest[].errorMessageCases[].status | no | the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status. | string |
| actions.rest[].errorMessageCases[].when | no | a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone. | string |
| actions.rest[].errorMessageCases[].key | yes | the i18n message key of the sentence to show, as `<area>.<widget>.<field>`. | string |
| actions.rest[].errorMessageCases[].params | no | the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives. | object |
| actions.rest[].errorMessageCases[].fallback | no | the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`. | string |
| actions.rest[].fanOutPath | no | name of an ARRAY field in the submitted values: the action fans out into ONE ordered write per element (for each write, that field is replaced by the single element before payload/payloadToOverride interpolation). The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics); onEventNavigateTo is not supported on a fan-out action | string |
| actions.rest[].ops | no | ordered list of DISTINCT writes applied as ONE gated set (e.g. one Form submit creating a Role AND its RoleBinding): each op resolves its OWN resourceRefId (verb + path + payload base) and builds its OWN payload/payloadToOverride against the SAME submitted values. The whole set is gated behind ONE aggregated blast-radius confirm and dispatched sequentially with stop-on-first-error and per-item results (W0-4 applySet semantics). Mutually exclusive with fanOutPath; onEventNavigateTo is not supported on a multi-op action. The action's own top-level payload/payloadToOverride are IGNORED when ops is present and its top-level resourceRefId is ignored for dispatch (it must still name a valid resource ref — point it at the first op's) | array |
| actions.rest[].ops[].resourceRefId | yes | the identifier of the resource ref this op targets: its verb (must be mutating), path and payload base | string |
| actions.rest[].ops[].fanOutPath | no | name of an ARRAY field in the submitted values: this op expands into ONE write per element, in the array's order (for each write that field is replaced by the single element before payload/payloadToOverride interpolation), e.g. one DELETE per access grant beside the DELETE of the user. An array with nothing in it adds no write. Absent: the op is one write. Not the action's own top-level fanOutPath, which stays exclusive with ops | string |
| actions.rest[].ops[].payload | no | static payload sent with this op's request | object |
| actions.rest[].ops[].payloadToOverride | no | list of this op's payload fields to override dynamically (values interpolate against the same submitted values as every other op) | array |
| actions.rest[].ops[].payloadToOverride[].name | yes | name of the field to override | string |
| actions.rest[].ops[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| actions.rest[].successMessage | no | a message that will be displayed inside a toast in case of success | string |
| actions.rest[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| actions.rest[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| actions.rest[].verify | no | makes the action check that a write really took effect, for a server that answers 2xx while silently ignoring part of the request (a CRD that prunes a field it does not know, say). A `${…}` jq expression evaluated after a 2xx over the same input as `successMessage`: the object the server answered is `.response`, the request body is `.json`. The check passes only when the result is exactly `true`; `false`, any other value, or an expression that fails to evaluate is a failed check. Write a comparison (`==`, `!=`, `and`, `//`), never an expression that returns text: the answer is read as JSON, so the text "true" would also read as true. Wanting a field set: `${ .response.spec.disabled == true }`; wanting it false or removed: `${ (.response.spec.disabled // false) != true }`. When the check fails the person gets a WARNING with `verifyFailedMessage` instead of the success toast, and nothing that follows only a success (navigating away, closing the form) happens; the page is refreshed as after any write. Applies to a single write: it is refused with `ops`, `fanOutPath` or `onEventNavigateTo`. | string |
| actions.rest[].verifyFailedMessage | no | what the warning says when `verify` fails. Unset: a generic text saying the write was accepted but the change did not take effect. Like `successMessage` it may be a `${…}` jq expression. | string |
| actions.rest[].verifyFailedMessageKey | no | the i18n message key for `verifyFailedMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `verifyFailedMessage` is shown, so keep writing it. | string |
| actions.rest[].verifyFailedMessageParams | no | the values for the placeholders of the message `verifyFailedMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `verifyFailedMessageKey`; if the message needs a value that is not here, `verifyFailedMessage` is shown. | object |
| actions.rest[].confirmAgentOnly | no | for a write to the person's OWN preferences (their saved layout, say): a click the person makes writes at once, with no write confirmation, because they just chose it on the page. The same action pressed on their behalf by an agent (Agentiko) keeps the standard write confirmation, with the words of `confirmation`. The write is audited either way, and carries no confirmation id when nobody confirmed it. Leave it unset for anything that is not the person's own setting. | boolean |
| actions.rest[].undo | no | makes the success toast carry an Undo button. Pressed, it sends the SAME request again (same target, verb and payload) with the fields of `restore` put back, so it undoes what the action replaced: give it the values as they were, which a widgetDataTemplate fills from the data (forPath: actions.rest[0].undo.restore). The values are literal text, never `${…}`. The toast stays for ten seconds, or until Undo is pressed. Undo is a write like any other: it is audited and, unless the action sets `confirmAgentOnly`, it asks for the standard write confirmation. | object |
| actions.rest[].undo.label | no | the Undo button's text. Absent, "Undo". | string |
| actions.rest[].undo.labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| actions.rest[].undo.labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| actions.rest[].undo.restore | yes | the payload fields the undo puts back, each as it was before the action | array |
| actions.rest[].undo.restore[].name | yes | path of the field in the request body | string |
| actions.rest[].undo.restore[].value | yes | the field's value as it was, as literal text | string |
| actions.rest[].onSuccessNavigateTo | no | url to navigate to after successful execution | string |
| actions.rest[].onSuccessSetExtras | no | extras the page's other widgets read, set from the answer once the write succeeded: key -> a `${…}` jq expression over the same input as `successMessage` (the object the server answered is `.response`, the request body is `.json`), or plain text kept as written. They live in this page's memory only: never in the address bar or the history, never stored, and they ride in the body of the sibling widgets' reads, not their URL. A value that is a string, number or boolean is kept as text; anything else is kept as its JSON text. Each value is cut at 512 characters and at most 16 keys are kept, so put a flag or a short message here and a long result in a stored object the sibling reads. A sibling reads them as `.<key>` in its `widgetDataTemplate` (snowplow merges extras into the top level of the template data, and a key the data already has wins over an extra of the same name, so choose names the page's RESTActions do not use); setting one reloads every widget on the page. `slice` and `error` are refused, and so is any name a RESTAction on the page uses as a stage name or `errorKey` (snowplow answers that read with a 400): give the keys a distinctive prefix, such as `probe` Leaving the page clears them all, and a Form's `clearExtrasOnEdit` clears chosen ones when a value is edited. Nothing is set when the write fails (see `onErrorSetExtras`). Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| actions.rest[].onErrorSetExtras | no | the same as `onSuccessSetExtras`, for a write the server refused: key -> a `${…}` jq expression over the error body as `.response` (and the request body as `.json`), or plain text. Lets a sibling widget show why a probe failed. A transport failure with no answer sets nothing. Applies to a single write: ignored with `ops` or `fanOutPath` | object |
| actions.rest[].onEventNavigateTo | no | conditional navigation triggered by a specific event | object |
| actions.rest[].onEventNavigateTo.eventReason | yes | identifier of the awaited event reason | string |
| actions.rest[].onEventNavigateTo.url | yes | url to navigate to when the event is received | string |
| actions.rest[].onEventNavigateTo.timeout | no | the timeout in seconds to wait for the event | integer |
| actions.rest[].onEventNavigateTo.reloadRoutes | no | Re-fetch the route table before navigating. Set it when the action creates its own destination — publishing a new page, for example — so the route exists by the time the navigation happens. | boolean |
| actions.rest[].onEventNavigateTo.loadingMessage | no | message to display while waiting for the event | string |
| actions.rest[].onEventNavigateTo.loadingMessageParams | no | the values for the placeholders of the message `loadingMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `loadingMessageKey`; if the message needs a value that is not here, `loadingMessage` is shown. | object |
| actions.rest[].onEventNavigateTo.loadingMessageKey | no | the i18n message key for `loadingMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `loadingMessage` is shown, so keep writing it. | string |
| actions.rest[].type | yes | type of action to execute | `rest` |
| actions.rest[].headers | yes | array of headers as strings, format 'key: value' | array |
| actions.rest[].payload | no | static payload sent with the request | object |
| actions.rest[].payloadToOverride | no | list of payload fields to override dynamically | array |
| actions.rest[].payloadToOverride[].name | yes | name of the field to override | string |
| actions.rest[].payloadToOverride[].value | yes | value to use for overriding the field. A `${…}` is a jq expression over the submitted values. Text with `{now}` in it is written when the action is fired, not when the page was built, with `{now}` replaced by that moment (an ISO 8601 UTC timestamp, `2026-12-14T21:30:05.123Z`): a second click sends a new one. It needs no form. | string |
| actions.rest[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.rest[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.copy | no | copy-to-clipboard actions: copy a value the page holds, with a toast that says so. Fire one from a Button (`clickActionId`) or a Table or Listy row action (`rowActions[].actionId`); nothing is sent to the server. | array |
| actions.copy[].id | yes | unique identifier for the action | string |
| actions.copy[].type | yes | type of copy action | `copy` |
| actions.copy[].text | yes | the exact text to put on the clipboard (a manifest, a command, a URL, an id). Fill it from data like any widgetData field (widgetDataTemplate, forPath: actions.copy[0].text). On a row action it may carry `${field}` placeholders, filled from the row the action was fired on; a placeholder with no plain value (missing, or a list) copies nothing and says so, never a half-filled text. | string |
| actions.copy[].successMessage | no | what the toast says once the text is copied. Unset: "Copied to the clipboard." | string |
| actions.copy[].successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| actions.copy[].successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| actions.navigate | no | client-side navigation actions | array |
| actions.navigate[].id | yes | unique identifier for the action | string |
| actions.navigate[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.navigate[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.navigate[].path | no | the identifier of the route to navigate to | string |
| actions.navigate[].pathValueKey | no | the key of a field of the row this action is fired from whose WHOLE value is the destination: an external URL (a change request, a ticket) or a route the server built. Used in place of `path`, so a `${field}` placeholder is not read as an expression. Only an http(s) URL (opened in a new tab with `noopener noreferrer`) or an in-app route (starts with a single `/`) is followed; any other value (`javascript:`, `data:`, `//host`), an empty one, or an action fired from no row is refused with one sentence and goes nowhere. Wins over `path` when both are set. | string |
| actions.navigate[].resourceRefId | no | the identifier of the k8s custom resource that should be represented | string |
| actions.navigate[].requireConfirmation | no | whether user confirmation is required before navigating | boolean |
| actions.navigate[].type | yes | type of navigation action | `navigate` |
| actions.openDrawer | no | actions to open side drawer components | array |
| actions.openDrawer[].id | yes | unique identifier for the drawer action | string |
| actions.openDrawer[].type | yes | type of drawer action | `openDrawer` |
| actions.openDrawer[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| actions.openDrawer[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| actions.openDrawer[].size | no | drawer size to be displayed | `default` \| `large` |
| actions.openDrawer[].title | no | title shown in the drawer header | string |
| actions.openDrawer[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.openDrawer[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.openDrawer[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| actions.openDrawer[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.openDrawer[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.openModal | no | actions to open modal dialog components | array |
| actions.openModal[].id | yes | unique identifier for the modal action | string |
| actions.openModal[].type | yes | type of modal action | `openModal` |
| actions.openModal[].resourceRefId | yes | the identifier of the k8s custom resource that should be represented | string |
| actions.openModal[].requireConfirmation | no | whether user confirmation is required before opening | boolean |
| actions.openModal[].title | no | title shown in the modal header | string |
| actions.openModal[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| actions.openModal[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| actions.openModal[].extras | no | request extras for every widget inside the drawer or modal this action opens, taken from the row the action was fired for (a row action of a Table or List): an object whose KEYS are the extras names the opened widgets read and whose VALUES name the row field each takes its value from, e.g. `{"rowName": "name"}`. Only the fields named here are passed, never the whole row. They go into the request (`?extras=`) of EVERY widget inside the drawer or modal, not only the first (a Flex holding a Descriptions and a Form: each is read on its own), and win over the page's own query and route extras there. Snowplow folds them into each widget's template data at the TOP LEVEL, so a widgetDataTemplate or resourcesRefsTemplate reads `.<key>` (not `.extras.<key>`); a key the widget's apiRef result already has WINS over the extra and silently shadows it, so choose distinctive keys (e.g. `rowNamespace`, `rowKind`, `rowName`). In an apiRef RESTAction the extras are read as `.<key>`, and in step filters also as `.extras.<key>`; a key that names a reserved dict key is refused with a 400. REQUIRED on the chart side: every widget in the drawer or modal that reads one of these keys must declare it in its `spec.keyExtras`; otherwise snowplow keys its cache without the row and can serve a cell stored for another row, or one stored with no extras, as an unprefilled answer. Without `extras`, or when fired from no row, the widget opens exactly as before. | object |
| actions.openModal[].loading | no | Whether this action shows an in-flight indicator while it runs. | object |
| actions.openModal[].loading.display | yes | Show the in-flight indicator. Set false to run the action without one. | boolean |
| actions.openModal[].customWidth | no | the custom width of the value, which should be used by setting the 'custom' value inside the 'size' property | string |
| actions.openModal[].size | no | sets the Modal size, 'default' is 520px, 'large' is 80% of the screen width, 'fullscreen' is 100% of the screen width, 'custom' should be used with the 'customWidth' property | `default` \| `large` \| `fullscreen` \| `custom` |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |
| rowSelectedKey | no | optional: the valueKey of a cell that marks the row as SELECTED. A row whose cell at this key has `stringValue` "true" is drawn in the selected background and announced as selected (aria-selected on a plain row, aria-current on a row that navigates, which is a button); every other row is as before. The RESTAction decides which row, from the page's own filter (e.g. the ?projects= a row's click set), so the row stays marked as the page is shared or reloaded. The cell needs no column. Unset, no row is marked and the table is drawn exactly as without it. | string |


[Examples](../src/examples/widgets/Table/Table.example.yaml)

---

### Tabs

Tabs display a set of tab items for navigation or content grouping

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| type | no | antd Tabs type | `line` \| `card` \| `editable-card` |
| size | no | antd Tabs size | `small` \| `middle` \| `large` |
| tabPlacement | no | antd Tabs tabPlacement | `top` \| `end` \| `bottom` \| `start` |
| centered | no | antd Tabs centered | boolean |
| allowedResources | yes | the list of resources that are allowed to be children of this widget or referenced by it | array |
| items | yes | the items of the tab list | array |
| items[].label | no | text displayed on the tab | string |
| items[].labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| items[].labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| items[].key | no | optional stable name of the tab, the same in every language: the value `?tab=` carries when this tab is open, and what a link's `?tab=` is matched against (case-insensitively), beside the tab's `label` and `resourceRefId`. Without it the address carries the label, which is written in the viewer's language, so a link with an English label opens the first tab in Italian. Choose the English label, in lower case, to keep every link that already names it working. | string |
| items[].resourceRefId | yes | the identifier of the k8s custom resource represented by the tab content | string |
| items[].title | no | optional title to be displayed inside the tab | string |
| items[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| items[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |


[Examples](../src/examples/widgets/Tabs/Tabs.example.yaml)

---

### Tag

Tag displays a small categorical label

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| label | yes | the tag text. A time in it is a token the browser writes, in the viewer's time zone with the full date on hover: `{ago:2026-11-04T10:10:27Z}` ("3 weeks ago"), `{age:…}` ("3 weeks"), `{moment:…}` ("4 Nov, 11:10") or `{date:…}` ("4 Nov"). Never a time formatted in jq: it is in UTC, and an age is frozen in snowplow's cache. | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| color | no | the pill's colour: a palette colour NAME (src/schemas/color.schema.json: success, warning, error, info, primary, gray, faint, green, orange, red, blue, violet, cyan, magenta, olive, slate), resolved for the light or dark mode and drawn as a soft-tint pill. Not an antd preset and not a hex: an unknown name draws gray and logs a warning. Free text until the portal has moved off `var(--…)` values (frontend#805) | string |
| variant | no | antd Tag variant | `filled` \| `solid` \| `outlined` |
| style | no | inline CSS style object passed through to the antd Tag (e.g. {"fontSize":"15px"}) | object |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |


[Examples](../src/examples/widgets/Tag/Tag.example.yaml)

---

### Theme

Theme applies tenant brand overrides app-wide (Brand v2, issue #49 §7). It renders no visible UI — a side-effect widget that sets CSS custom properties on :root. Mount one globally (e.g. in the app-shell).

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| mode | no | when set, PIN the color mode (overrides the user's light/dark toggle preference for this tenant) | `dark` \| `light` |
| logo | no | tenant brand logo (used on the login panel; sider brand is chart-driven) | object |
| logo.url | no | logo image URL | string |
| logo.alt | no | logo alt text | string |
| logo.altParams | no | the values for the placeholders of the message `altKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `altKey`; if the message needs a value that is not here, `alt` is shown. | object |
| logo.altKey | no | the i18n message key for `alt`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `alt` is shown, so keep writing it. | string |
| token | no | overridable Tier-1 design tokens. Applied as CSS custom properties (--krateo-* / legacy --*-color) at runtime, so CSS-module and index.css styling re-tint. Only these named tokens are overridable. | object |
| token.colorPrimary | no | brand/interaction colour → --primary-color + --krateo-color-action-primary | string |
| token.colorBgLayout | no | page background → --background-color + --krateo-color-background-base | string |
| token.colorBgContainer | no | card/panel surface → --panelbg-color + --krateo-color-background-surface | string |
| token.colorBorder | no | hairline border → --border-color + --krateo-color-border-subtle | string |
| token.colorText | no | default text → --text-color + --krateo-color-text-default | string |
| token.fontFamily | no | UI font stack → --font-family + --krateo-font-ui | string |
| token.fontSize | no | base font size in px | integer |
| custom | no | non-token brand chrome overrides (sidebar + nav) | object |
| custom.sidebar | no | sidebar rail gradient stops (→ --krateo-nav-gradient-* / --menubgstart/end-color) | object |
| custom.sidebar.bgGradientStart | no | Start colour of the sidebar background gradient. | string |
| custom.sidebar.bgGradientEnd | no | End colour of the sidebar background gradient. | string |
| custom.menu | no | sidebar nav-item colours (→ --menuitem-color / --menuitembg-color / --krateo-nav-item*) | object |
| custom.menu.itemColor | no | Text colour of an idle menu item. | string |
| custom.menu.itemHoverColor | no | Text colour of a menu item under the pointer. | string |
| custom.menu.itemSelectedBg | no | Background of the selected menu item. | string |
| custom.menu.itemSelectedColor | no | Text colour of the selected menu item. | string |

---

### ThemePreview

ThemePreview draws a small sample of the portal (a sidebar with menu items, a card, a status tag and a primary button) in the colours, font and sidebar the surrounding Form currently holds, so a theme can be judged before it is saved. It reads the Form's live values under the Theme's own field paths (token.colorPrimary, token.colorBgContainer, token.colorBgLayout, token.colorBorder, token.colorText, token.fontFamily, token.fontSize, custom.sidebar.bgGradientStart, custom.sidebar.bgGradientEnd, custom.menu.itemColor, custom.menu.itemHoverColor, custom.menu.itemSelectedBg, custom.menu.itemSelectedColor, mode); a value the Form does not hold shows the portal's default for it. It is display-only and submits nothing.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| brand | no | the name shown at the top of the sample sidebar | string |
| brandParams | no | the values for the placeholders of the message `brandKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `brandKey`; if the message needs a value that is not here, `brand` is shown. | object |
| brandKey | no | the i18n message key for `brand`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `brand` is shown, so keep writing it. | string |
| contrastCheck | no | when true, a line under the sample says how readable the Form's text colour is on its card and page background colours (WCAG contrast ratio, AA asks for 4.5 : 1), and warns when either falls below it, so an unreadable theme is seen before it is saved. A colour that is not a hex or rgb value is left out of the check. Absent or false: the sample is drawn alone. | boolean |
| menuItems | no | the labels of the sample sidebar's menu items, in order | array |
| menuItemKeys | no | the i18n message keys for `menuItems`, by position: the key at index N names the message for the label at index N, as `<area>.<widget>.<field>`. When the catalog has an entry for it the sample shows that text in the viewer's language; otherwise the label at the same position in `menuItems` is shown, so keep writing it. An empty entry, or a position past the end of this list, shows the label as written. | array |
| selectedIndex | no | which menu item (0-based) is drawn selected | integer |
| heading | no | the sample page's heading | string |
| headingParams | no | the values for the placeholders of the message `headingKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `headingKey`; if the message needs a value that is not here, `heading` is shown. | object |
| headingKey | no | the i18n message key for `heading`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `heading` is shown, so keep writing it. | string |
| body | no | the text inside the sample card | string |
| bodyParams | no | the values for the placeholders of the message `bodyKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `bodyKey`; if the message needs a value that is not here, `body` is shown. | object |
| bodyKey | no | the i18n message key for `body`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `body` is shown, so keep writing it. | string |
| tag | no | the word on the sample status tag | string |
| tagParams | no | the values for the placeholders of the message `tagKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `tagKey`; if the message needs a value that is not here, `tag` is shown. | object |
| tagKey | no | the i18n message key for `tag`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `tag` is shown, so keep writing it. | string |
| buttonLabel | no | the label of the sample primary button | string |
| buttonLabelParams | no | the values for the placeholders of the message `buttonLabelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `buttonLabelKey`; if the message needs a value that is not here, `buttonLabel` is shown. | object |
| buttonLabelKey | no | the i18n message key for `buttonLabel`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `buttonLabel` is shown, so keep writing it. | string |


[Examples](../src/examples/widgets/ThemePreview/ThemePreview.example.yaml)

---

### Timeline

Timeline displays a vertical (or horizontal) sequence of events in chronological order

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| allowedResources | no | the resource plurals this container may hold as children. Typed loosely on purpose — the per-widget enums drifted and enforced nothing; containment is checked by the chart lint (design rule X5) against the real widget registry. | array |
| items | yes | the timeline nodes, in display order (antd Timeline `items`) | array |
| items[].title | no | the label on the opposite side of the rail, e.g. a timestamp (antd item `title`, formerly `label`) | string |
| items[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| items[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| items[].content | no | the body of the node, e.g. the event reason and message (antd item `content`, formerly `children`) | string |
| items[].contentParams | no | the values for the placeholders of the message `contentKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `contentKey`; if the message needs a value that is not here, `content` is shown. | object |
| items[].contentKey | no | the i18n message key for `content`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `content` is shown, so keep writing it. | string |
| items[].color | no | the dot colour: a palette colour NAME (resolved through the shared palette for the light or dark mode, never an antd preset or a hex). Unset, the dot takes the primary colour | `success` \| `warning` \| `error` \| `info` \| `primary` \| `gray` \| `faint` \| `green` \| `orange` \| `red` \| `blue` \| `violet` \| `cyan` \| `magenta` \| `olive` \| `slate` \| `gold` \| `amber` \| `teal` \| `darkBlue` |
| items[].icon | no | a font awesome icon name rendered instead of the dot (eg: `fa-check`) (antd item `icon`, formerly `dot`) | string |
| items[].placement | no | which side of the rail the content sits on when `mode` is `alternate` (antd item `placement`, formerly `position`) | `start` \| `end` |
| items[].loading | no | render this node as in-progress (a spinning dot). Replaces antd's deprecated `pending` prop | boolean |
| items[].resourceRefId | no | optional id of a widget to render inline below this node's content (e.g. a button opening the event's object) | string |
| mode | no | where the content sits relative to the rail (antd Timeline `mode`) | `start` \| `end` \| `alternate` |
| orientation | no | the layout orientation of the timeline (antd Timeline `orientation`) | `vertical` \| `horizontal` |
| reverse | no | render the items in reverse order | boolean |
| titleSpan | no | how many of the 24 grid columns the `title` column takes (eg: `4` for a column of timestamps) (antd Timeline `titleSpan`) | integer |
| variant | no | the dot style (antd Timeline `variant`) | `outlined` \| `filled` |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |


[Examples](../src/examples/widgets/Timeline/Timeline.example.yaml)

---

### Tree

Tree renders a hierarchy as an antd Tree: resources and what they own, a catalog by category, a folder layout. The nodes arrive as a FLAT list where each node names its parent (`parentKey`), because that is the shape a RESTAction's jq produces naturally and because a CRD schema cannot recurse. A node can open a page (`navigateTo`).

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| items | yes | the nodes, as a flat list. Siblings keep the order they have here. A node whose `parentKey` names no node in the list is shown at the root, so a filtered answer never loses a branch. | array |
| items[].key | yes | unique among the nodes: what `parentKey`, `defaultExpandedKeys` and `selectedKey` name (antd TreeNode `key`). When two nodes share a key, the first wins | string |
| items[].parentKey | no | the `key` of the node this one sits under. Unset, the node is a root | string |
| items[].title | yes | the node's label (antd TreeNode `title`) | string |
| items[].titleParams | no | the values for the placeholders of the message `titleKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `titleKey`; if the message needs a value that is not here, `title` is shown. | object |
| items[].titleKey | no | the i18n message key for `title`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `title` is shown, so keep writing it. | string |
| items[].description | no | a short muted note after the title, in the data face (eg: a kind, a version, a count) | string |
| items[].descriptionParams | no | the values for the placeholders of the message `descriptionKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `descriptionKey`; if the message needs a value that is not here, `description` is shown. | object |
| items[].descriptionKey | no | the i18n message key for `description`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `description` is shown, so keep writing it. | string |
| items[].icon | no | a font awesome icon name shown before the title (eg: `fa-folder`) (antd TreeNode `icon`) | string |
| items[].color | no | the icon colour: a palette colour NAME (resolved through the shared palette for the light or dark mode, never an antd preset or a hex). Unset, the icon takes the muted text colour | `success` \| `warning` \| `error` \| `info` \| `primary` \| `gray` \| `faint` \| `green` \| `orange` \| `red` \| `blue` \| `violet` \| `cyan` \| `magenta` \| `olive` \| `slate` \| `gold` \| `amber` \| `teal` \| `darkBlue` |
| items[].navigateTo | no | the page selecting this node opens: an app path (eg: `/compositions/demo/my-app`) or an absolute URL. Unset, the node is not selectable | string |
| items[].disabled | no | show the node greyed out and not selectable (antd TreeNode `disabled`) | boolean |
| defaultExpandAll | no | open every node on first render (antd Tree `defaultExpandAll`) | boolean |
| defaultExpandedKeys | no | the nodes open on first render; their ancestors open with them (antd Tree `defaultExpandedKeys` with `defaultExpandParent`) | array |
| selectedKey | no | the node shown as selected, eg: the one whose page is open. Its ancestors open with it, so it is in view on first render | string |
| showLine | no | draw the connector lines between parent and children (antd Tree `showLine`) | boolean |
| height | no | a fixed height in pixels: the tree scrolls inside it and draws only the nodes in view, for large trees (antd Tree `height`, virtual scroll) | integer |
| watch | no | live-refresh watch: involvedObject(s) this widget is tied to (see src/schemas/watch.schema.json). A matching k8s event refetches the widget. | array |
| watch[].apiVersion | yes | group/version, e.g. composition.krateo.io/v1alpha1 | string |
| watch[].kind | yes | e.g. DemoClaim | string |
| watch[].namespace | no | scope to a namespace; omit to match any | string |
| watch[].name | no | a specific object; omit to match any object of this kind ("GVR-level") | string |


[Examples](../src/examples/widgets/Tree/Tree.example.yaml)

---

### Upload

Upload lets the user select files and uploads them to a resolved backend endpoint (resourceRefId) with the current bearer token

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| resourceRefId | yes | the id of the resourceRef (in resourcesRefs) describing the upload target endpoint | string |
| label | no | the label shown on the upload control | string |
| labelParams | no | the values for the placeholders of the message `labelKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `labelKey`; if the message needs a value that is not here, `label` is shown. | object |
| labelKey | no | the i18n message key for `label`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `label` is shown, so keep writing it. | string |
| name | no | antd Upload `name` — the multipart form field name for the file (defaults to `file`); legacy `fieldName` still accepted | string |
| listType | no | how the uploaded file list is rendered | `text` \| `picture` \| `picture-card` \| `picture-circle` |
| accept | no | the accepted file types (the input `accept` attribute, eg: `.json,.yaml`) | string |
| multiple | no | whether multiple files can be selected | boolean |
| directory | no | whether to allow selecting an entire directory | boolean |
| maxCount | no | the maximum number of files allowed | integer |
| successMessage | no | message displayed in a toast after a successful upload | string |
| successMessageParams | no | the values for the placeholders of the message `successMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `successMessageKey`; if the message needs a value that is not here, `successMessage` is shown. | object |
| successMessageKey | no | the i18n message key for `successMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `successMessage` is shown, so keep writing it. | string |
| errorMessage | no | message displayed in a toast when an upload fails | string |
| errorMessageParams | no | the values for the placeholders of the message `errorMessageKey` names, e.g. `{"count": 46}` for `{count, plural, one {# kind} other {# kinds}}`. Read only with `errorMessageKey`; if the message needs a value that is not here, `errorMessage` is shown. | object |
| errorMessageKey | no | the i18n message key for `errorMessage`, as `<area>.<widget>.<field>`. When the catalog has an entry for it the page shows that text in the viewer's language; otherwise `errorMessage` is shown, so keep writing it. | string |
| errorMessageCases | no | what a refused write says, chosen when the refusal arrives rather than written beforehand: the first case that matches the response wins, and its `key` names the catalog message the toast shows in the viewer's language, with `params` as its arguments. A case with `status` matches that HTTP status (`"409"`) or a class of them (`"4xx"`, `"5xx"`); with `when`, a `${...}` jq expression over the refusal (`.response`, with the submitted values as `.json`), it matches when the expression is true; with both, both must hold; with neither it matches every refusal (put it last). A param value that starts with `${` is a jq expression over the refusal (`.response`, `.json`), so a message can name what the server named. When no case matches, or the matching key has no catalog entry and no `fallback`, the action's `errorMessage` (or the standard sentence) is shown, as before. Omit it for no change. | array |
| errorMessageCases[].status | no | the HTTP status this case answers: `"409"`, or a class: `"4xx"`, `"5xx"`. Omit it to match any status. | string |
| errorMessageCases[].when | no | a `${...}` jq expression over the refusal (`.response.reason`, `.response.details.causes[0].field`; the submitted values are `.json`); the case matches when it yields true. Omit it to match on status alone. | string |
| errorMessageCases[].key | yes | the i18n message key of the sentence to show, as `<area>.<widget>.<field>`. | string |
| errorMessageCases[].params | no | the values for the placeholders of the message `key` names. A string that starts with `${` is a jq expression over the refusal (`.response`, `.json`), resolved when the refusal arrives. | object |
| errorMessageCases[].fallback | no | the sentence shown when the catalog has no entry for `key` (or lacks a value for a placeholder); keep writing it, as for any `*Key`. | string |


[Examples](../src/examples/widgets/Upload/Upload.example.yaml)

---

### YamlViewer

YamlViewer receives a JSON string as input and renders its equivalent YAML representation for display.

#### Props

| Property | Required | Description | Type |
|----------|----------|-------------|------|
| publicSource | no | a small same-origin JSON this widget reads in the browser, with no credential, whose fields feed the widget's text and visibility: `GET <path>` anonymously, only on a path under the installation's public allowlist (config `PUBLIC_POST_PATHS`, the same one the public forms post to). Its fields are used in two ways: a `*Params` value written `{source:<field>}` (a dotted path into the JSON; `{source:<field>|hours}`, `|minutes` or `|days` divides a number of seconds and rounds) is filled from it, and `visibleWhenSource` decides whether the widget shows at all. A number a widget needs from it is written by `fill` (below). If the read fails (404, network, not JSON, a path off the allowlist) every field is absent: a text whose params name an absent field is not shown, never guessed, and a `visibleWhenSource` widget is hidden. Omit it for a widget that reads nothing. | object |
| publicSource.path | yes | an absolute path of this origin, e.g. `/request-access/api/v1/config` | string |
| publicSource.fill | no | numbers from the source written into this widget's own data, like `widgetDataTemplate` but with the value from the source: each entry sets `forPath` (a dotted path into widgetData, e.g. `submitCooldown.seconds`) to the source's number at `source`. When the source failed, lacks the field or it is not a number, `forPath` is left unset, so the feature it feeds (a client-side cooldown) stays off. | array |
| publicSource.fill[].forPath | yes | dot-path inside widgetData to write, e.g. `submitCooldown.seconds` | string |
| publicSource.fill[].source | yes | the field of the source's JSON (a dotted path) whose number goes there | string |
| visibleWhenSource | no | show this widget only while a field of its `publicSource` equals a value, for an opt-in feature (the page hides its Resend form while `resendEnabled` is not true). While the source is loading, failed, or lacks the field, the widget is hidden. Without a `publicSource` it is always hidden. | object |
| visibleWhenSource.field | yes | the field of the source's JSON, as a dotted path | string |
| visibleWhenSource.equals | yes | the value the field must equal, exactly (`true`, `24`, `"enabled"`) | boolean | integer | string |
| json | yes | json string to be converted and displayed as yaml | string |


[Examples](../src/examples/widgets/YamlViewer/YamlViewer.example.yaml)
