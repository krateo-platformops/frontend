# Layer 3 — Composition rules

These govern how a page is assembled from widget CRs. Over half the recommended fixes in the backlog were marked “CR-only”, and this layer had no contract at all — [#57](https://github.com/krateo-platformops/frontend/issues/57) is its only precedent, written because *“this portal is the pattern future CR implementations will copy.”*

## Page structure

### P1 — One way back. The breadcrumb is it.

**Status:** CR

Never add a `← Back to X` link. Filed four times, on four pages, with an identical fix each time — the cleanest illustration in the set of a missing contract.

There is also only one breadcrumb: see [P27](#p27--one-breadcrumb-per-page-and-it-is-the-shells).

*Evidence: #69 §0.2 · #78 §0.2 · #82 §0.4 · #83 §0.3*

### P2 — No eyebrow label above a page title.

**Status:** CR

“CONSOLE”, “CATALOG” and similar were each removed individually. The title names the page; the eyebrow restates the nav.

*Evidence: #80 §0.3 · #82 §0.2*

### P3 — Say it once per page.

**Status:** CR

A tab’s `title` must not restate its own content heading; a subtitle must not repeat the title. Ten findings across seven issues are variations of this.

```
# tabs.obs-main.yaml — #83 §0.1
items:
  - label: Reconciliation
    title: Composition health from live cluster snapshots  # verbatim duplicate of the section below
```

*Evidence: #69 §0.5 · #72 §0.1 · #82 §0.3 · #83 §0.1*

### P4 — Counters sit beside the title, in brackets, on the title’s own type step.

**Status:** CR

*Evidence: #82 §0.3 · #86 §0.3*

### P5 — Toolbar: filter chips left, search right, one line. Chip groups stack as left-aligned rows.

**Status:** CR

Seven findings across five pages.

*Evidence: #75 §0.2 · #79 §0.1–0.2 · #80 §0.1 · #82 §0.1 · #86 §0.4*

### P6 — One primary action per container — a page header *or* a self-contained panel. The Agentiko entry point is not counted.

**Status:** CR → **enforced** — the composition lint's `one-primary` rule

**Rescoped.** This previously read “per header”, which was too narrow: the same discipline is already applied at panel level, and #86 §0.9a treats an Alert-detail panel as its own primary budget independent of the page header.

A container is whatever names the buttons as its own children: a `PageHeader`'s `items`, a panel's `items`, a Card's `extraRefId` slot. Among those, **one** is filled — the action the container is for — and the rest are `type: default`. A Button with no `type` counts as filled too, because that is how the widget draws it. The one violation found when the rule landed was an incident remediation's “I applied it”, filled beside “Run apply”.

> **Decided 2026-10-13: the Autopilot entry point does not spend the budget.** This rule used to
> say the Autopilot CTA “competes for the same single slot as any other button … never
> automatically primary”. [A4](05-agent-parity.md) has since made it filled everywhere, so the two
> rules disagreed: every page with an Autopilot entry point either broke this one or demoted its
> own action. The resolution is the one the pages already showed: “Ask Autopilot →” sits *beside*
> the container's primary — Alerts' “New alert”, the builders' compose button, a composition's
> Sync — never instead of it, and the container keeps exactly one primary of its own. Where it
> sits is [A5](05-agent-parity.md)'s business.

*Evidence: #78 §0.4 · #84 §0.1 · #86 §0.9 — rescoped by the parity audit · exemption decided 2026-10-13*

### P7 — Don’t spend two panels on two facts.

**Status:** CR

Twelve findings across seven issues. Collapse a thin second column into the first; keep a split only when both columns carry a real section.

*Evidence: #69 §0.9 · #72 §0.7 · #78 §0.5 · #80 §0.2 · #82 §0.6 · #86 §0.7*

### P8 — Tabs when the reader comes for one; stacked sections when they need more than one.

**Status:** CR

The discriminator is not how many sections there are — it is whether a single visit needs more than one of them. Alert detail stacks, because the pipeline walk, the config panel and the linked incident are one story about one object. The agents page tabs, because a visit wants the inventory *or* the topology, never both.

Three tests for the ambiguous middle: would anyone **compare** two of them (tabs make that impossible)? Is there an **obvious default** (if not, the first tab is an arbitrary decision nobody made)? Are they **short** (stacking beats a click)?

Two costs to accept before choosing tabs. **Deep-linking is one-way:** `?tab=Telemetry` lands on a tab, but the widget is uncontrolled, so switching does not update the URL — you can link into a tab, you cannot share the tab you switched to. And **hidden content is unsearchable** — Ctrl-F finds nothing on an inactive tab.

A third option is often the right one: if the sections are genuinely different subjects rather than facets of one, they want their own **pages and nav entries**. Tabs are for the same subject at the same level.

Observed practice backs this: only 4 of 612 CRs use Tabs, in two shapes — page-level alternatives (`obs-main`: Reconciliation / Telemetry / Components) and panel-level views of one object (`incident-why`: Reasoning trace / Verdict / Gaps). Everything else stacks.

**Diagnostic:** if you are reaching for a divider, ask whether those sections belong on the same screen at all. The agents page was reported as “sections are not clearly divided” — they were not under-separated, they were wrongly co-located.

Mechanical note: the `Tabs` enum carries `cols` but not `flexes`, so a section built as a `Flex` needs a one-level `Col` wrapper. `Col` does allow `flexes`.

*Evidence: verified on origin/main: `Tabs.tsx:45-62` (uncontrolled `defaultActiveKey`, `?tab=` honoured) · 4 Tabs CRs across 29 page compositions*

### P9 — Vertical rhythm between page sections keys off one spacing step.

**Status:** open → **closed** — one step, `middle` (8px), across all 31 roots, lint-enforced — **residual:** one grid still sets its own step

> **2026-09-15 reconciliation.** The transition above is real but over-claimed: a live counterexample remains. `ui/src/widgets/Row/Row.module.css:40-42` — `.row .column { margin-bottom: var(--spacing-lg) }` (24px) against the roots' `middle` (8px). Verified by an adversarial pass whose brief was to refute the closure, not to confirm it — 15 of 18 markers examined failed that way, which is the direction that matters, since a rule marked fixed is a rule nobody re-checks.

#54 §0.6 asked for a standard gap between major sections and a smaller one within a section. No shared page-rhythm convention exists, so each page's section gap stays ad hoc.

> **Corrected.** This rule used to justify itself with "with no `PageHeader` (C5)". C5 has been
> built and adopted for some time — the chart renders 28 `PageHeader` CRs — so as written the rule
> told a reader that a component with 28 shipped instances was missing. The gap is real; that
> particular reason for it is not, and a rule that argues from a false premise is easy to dismiss
> for the wrong reason.

> **Re-measured 2026-09-14.** This rule described the convention as non-existent after
> [#192](https://github.com/krateo-platformops/portal/pull/192) had already chosen one. All 31 page
> roots are vertical `Flex` CRs, enumerated by walking the nav the way the P25 lint resolver does —
> 26 in `helm/portal`, 5 in `helm/portal-agents`. Distribution **today: `middle` 25, `large` 6**;
> nothing else, no numeric gap, no `gutter`, no inline margin. Before #192 the same 31 split
> `middle` 16 / `large` 13 / `small` 1 / unset 1.

**The value in px, because the label misleads.** Both themes apply antd's `compactAlgorithm`, which
halves the size ramp, so `middle` is **8px here, not the 16px antd documents** — `spacing.sm`,
`--krateo-space-2`. `large` is 16px, `spacing.md`, `--krateo-space-4`. Both land exactly on scale;
nothing measured is off-scale. Anyone reading "middle" against antd's own docs will reason from the
wrong number, which is why the px belongs in the rule and not just the label.

**The question this rule sat on, and what settled it.** `middle` is 8px while a card grid inside a
section sits on `Row`'s hardcoded 16px gutter, so sections are *closer together* than the cards
inside them. That looks like an inversion, and the obvious fix is to loosen the section gap to 24px.

**[G10](06-composition-patterns.md) settles it the other way, and G10 wins:** *"Spend vertical space
on rows; spend almost none on the frame around them. When a page feels cramped, the fix is nearly
always removing chrome, not loosening data."* The gap between sections **is** frame. The 16px between
cards is closer to data. So thin-frame-around-looser-data is not an inversion to fix — it is G10
working as intended, and loosening the section gap would have spent the density budget in exactly
the place G10 names as wrong.

> This was nearly decided the other way from a generic layout principle (between-section should
> exceed within-section) applied without checking whether this product had a stated position on
> density. It does — G10, plus `flex.dashboard-flex.yaml`, which records the dashboard being
> deliberately tightened "so the dashboard reads closer to the dense one-screen mockup". A design
> system exists to answer this kind of question; the failure mode is not consulting it.

**Landed:** the 6 remaining `large` roots moved to `middle`. Each had a local reason — `page-access-detail`
cited #88 §0.6, "the Cards' own padding plus the larger inter-card gap give the visual separation" —
and those reasons are exactly what one shared step overrides: the Cards' own padding carries the
separation, and the gap between them is frame.

**Enforced** by `lint-portal-consistency.py` rule `section-rhythm`, which reuses P25's nav-walk via
the shared `page_roots()` resolver — the 6 stragglers are precisely the roots a name-shaped survey
misses, and two rules re-deriving "what is a page root" independently is how that count went wrong
four times. A root declaring no `gap` is reported too: inheriting a default is not a decision.

The **within-section** step is `small`/4px, already used by 24 of the 56 non-root Flex CRs. P9 does
not govern it — rhythm *between* sections is the page's business, *within* one is that section's.

> **Coverage, and the rule that now guards it.** The agents pages are gated behind
> `.Values.agents.enabled`, which defaults off — so a default-values render gives the nav 26 roots
> while the chart ships 31, and P9 and P25 both *passed over 26 of them in silence*. That is the
> failure this file exists to prevent, committed by its own newest rule.
>
> `root-coverage` closes it: every `page-*` CR must be nav-reachable. Zero are unreachable in a
> correct render; a default render now reports the 5 agents pages by name and says which flag is
> missing. Starting from the nav is still right — a lint that cannot see a case must **say so**
> rather than count the blind spot as a pass.

*Evidence: #54 §0.6 — the rhythm convention is still unresolved; the C5 dependency is not*

### P25 — Every page the nav declares opens on a `PageHeader`.

**Status:** gap → **fixed** — `/profile`, which is not a nav-declared page, opens on a `ScreenHeader` h1 (2026-12)

> **2026-09-15 reconciliation.** The transition above is real but over-claimed: a live counterexample remains. `ui/src/pages/Profile/Profile.tsx:30-31` — a bare `<Card>`, no `PageHeader`, and the page names itself nowhere. Verified by an adversarial pass whose brief was to refute the closure, not to confirm it — 15 of 18 markers examined failed that way, which is the direction that matters, since a rule marked fixed is a rule nobody re-checks.

A page names itself, in the same place, in the same type ramp. It is the most visible consistency
rule here — and until the lint gained P25 the only thing enforcing it was someone running a survey
and counting.

Those surveys were wrong three times, and each new one inherited the previous blind spot, because
each looked for the *shape a page header was expected to have* rather than for the page:

| method | what it missed |
|---|---|
| by name (`pageheader.*`, `*-header-block`) | `/agents/{ns}/{name}` and `/alerts/{ns}/{name}`, which spell their parts `-titleline` |
| one document per file | `/marketplace/{name}` — `marketplace-detail.yaml` holds fifteen documents and opens with a RESTAction, so the file was classified as a RESTAction and its five-CR header never seen |
| first child must be a container | `/builderdemo`, which opened on a bare `Paragraph` |
| **this rule's own first draft** | every page whose `items` are assembled by a jq template — 5 of 31 routes. It returned a `templated` sentinel and the caller treated it as a PASS. Every detail page in this chart is authored that way, so the exemption landed exactly on the page class the rule existed for, including the same two `-titleline` pages the first survey missed |

Each method also produced a *confident count*, which is what made the error durable: "25 of 26
migrated" was reported three times, from three parsers that shared a blind spot — and then a fourth
time by the lint written to end the counting, which reported `0 violations` while two pages had
never been migrated at all.

The fourth one is the instructive one, because it was written *in response* to the first three and
still reproduced the family: it looked for the shape a page was expected to have (a static `items`
list) and treated everything else as fine. **A rule that cannot read a case must say so, not pass
it.** P25 now recovers the first child from the template's own first `resourceRefId` literal, and
reports a page it genuinely cannot read as undetermined rather than clean.

P25 therefore starts from the **nav**, which is what actually makes something a page, and resolves
the first child the way the renderer does — `widgetData.items[0]`'s `resourceRefId` through the CR's
own `resourcesRefs`. It cannot go stale against a naming convention, and a page added tomorrow is
covered without anyone remembering to re-survey.

The opt-out is an annotation on the page root, `krateo.io/no-page-header: <reason>`, so an exception
has to be written down where reviewers see it. `page-access-detail` carries the only one: it
resolves two apiRefs and assembles its title line from both, so a single `PageHeader` would have to
pick one and drop the other. An exclusion list inside the lint is precisely how the hand surveys
drifted.

Pairs with [P10](#p10--a-declared-navigation-must-resolve--or-must-not-be-declared): P10 asks
whether a declared route resolves at all, P25 asks whether what it resolves to names itself.

Resolution is by **(plural, name)**, never by name alone — 28 names in this chart are shared across
kinds, so a name-keyed index resolves to whichever document helm rendered last, which is decided by
template filename order. The first draft of this rule keyed by name and got the right answer by
luck. The plural is already in hand: it is the `resource` on the `resourcesRefs` entry being
followed.

*Evidence: run against the chart before the fix the rule reproduced all four gaps found by hand;
after the templated-items defect was fixed it found two more that had never been migrated —
`page-alert-detail` and `page-agent-detail`, the same two the very first hand survey missed. The
violations fixture now carries a templated page, and reverting the rule to the old behaviour makes
that fixture go silent (1 -> 0), which is the regression test the first draft lacked*

### P26 — A header's actions sit on its trailing edge, on one row, centred on the title and subtitle together; with no subtitle, level with the title.

**Status:** **enforced** — by construction (`PageHeader`, `ScreenHeader`) and by two checks

A header is two columns. On the left, the text block: the title line (title, counter, tags) and the
subtitle under it. On the right, on the trailing edge: the status first (*Saved · 23:00*, a file
count, an exception pill), then the actions in reading order with the primary last, nearest the
edge.

- **With a subtitle**, the action row is centred vertically on the **whole** text block — between
  the title and the subtitle, not pinned to either line.
- **With no subtitle**, the text block is the title, so the row is level with the title.
- **Never stacked while they fit.** The actions are one row that does not shrink. When the header is
  tight the text block gives way first, wrapping inside its own box; only when the row cannot sit
  beside it at all does the row drop under it — still one row, still on the right edge. Only a row
  wider than the header itself (three buttons on a 390px phone, 418px of them) wraps, inside the
  header and still on its right edge: a row past the viewport with its last button cut off is the
  worse failure (WCAG 1.4.10), and `layout.spec.ts` measures both.

This holds for every action, including the Agentiko entry point
([A4](05-agent-parity.md), [A5](05-agent-parity.md)): it is one of the actions, and sits where they do.

Reported on the Page composer, which put *Preview · Undo · Publish · Close draft* under its
description, on the left — with a stylesheet rule (`.actions { align-self: flex-start }`) saying so
on purpose — while the Controller Builder put the same buttons top-right. Both were hand-built
`<header>`s inside one component, `BuilderHost`, one per frame: the chrome differed because nothing
said it could not ([C5](02-components.md#c5--pageheader--eyebrow-title-counter-tags-actions-subtitle-in-one-place)'s "the body may differ; the chrome may not",
inside the app).

- **CR pages** get it from `PageHeader`: its `items` render as that trailing row.
- **Screens the app builds** use `components/ScreenHeader`: the same shape, with `status` and
  `actions` slots and no alignment prop. `BuilderHost` uses it in every frame.
- **Checked twice:** `ui/src/test/screenHeaders.test.ts` fails on a hand-built `<header>` holding a
  button; `ui/visual/layout.spec.ts` measures both headers in a browser, at 1440/1024/600px, with
  and without a subtitle: all the buttons share one row, they read left to right, the row ends at
  the header's right edge, its middle is within 2px of the text block's middle (the title's alone
  when there is no subtitle), at narrow widths it sits under the text, and the status precedes the
  actions. The second matters because a screenshot baseline can be
  regenerated to match a mistake; a geometric assertion cannot.

Generalises two narrower rules that already said the same thing for their own containers:
[P23](#p23--form-actions-draft-left-cancel-and-primary-grouped-right-primary-last) (forms) and A5
(the Agentiko CTA).

> **Decided 2026-10-08, replacing the first version of this rule** ("a screen's actions sit on its
> title's row"). The product call: no button pinned to the title's line, no buttons stacked, and the
> action row centred on the text it belongs to. A variant pinning the row to the subtitle's line was
> tried the same day and replaced by this one.

*Evidence: the first version, measured, found a defect before any page did — at 1024px a long
title and meta at h2 pushed the actions under the title. Pointing the structural check at
`BuilderHost` as it was before ScreenHeader reports both hand-built headers; putting the actions
back on the title's line or the subtitle's, or letting their row wrap, fails the geometric checks*

### P27 — One breadcrumb per page, and it is the shell's.

**Status:** **enforced** — app side and chart side

The shell renders the page's breadcrumb above every page. Nothing under it repeats the trail: no
second `Breadcrumb`, and no eyebrow spelling the path (`Controller Builder / Compose`). A context
eyebrow is not a trail — `Platform · tenant x` names where you are, it does not repeat how you got
there.

Reported on the composers, which printed `<Builder> / Compose` as an eyebrow above the title, right
under the shell breadcrumb that already said it — in three of `BuilderHost`'s frames. It was also a
[P2](#p2--no-eyebrow-label-above-a-page-title) violation, in the one place P2 had never been checked:
the app's own code.

- **By construction:** `PageHeader` has no eyebrow field and `ScreenHeader` has no eyebrow or crumb
  slot, so neither header can grow one.
- **App side:** `ui/src/test/screenHeaders.test.ts` fails on an element styled as an eyebrow whose
  text (literal, template, or a same-file constant) spells a path, and on an import of antd's
  `Breadcrumb` anywhere but the shell's component and the CR widget.
- **Chart side:** the composition lint's `second-breadcrumb` rule fails on a `Breadcrumb` widget in a
  chart, or an eyebrow Paragraph spelling a path. A portal with no shell breadcrumb opts a Breadcrumb
  CR out with `krateo.io/own-breadcrumb`.

Pairs with [P1](#p1--one-way-back-the-breadcrumb-is-it): P1 says the breadcrumb is the only way
back; P27 says there is only one of it.

*Evidence: the portal chart has no Breadcrumb CR and no path eyebrow (0 violations); `BuilderHost` as
it was on main fails the app-side check on all three eyebrows*

## Behaviour and honesty

### P10 — A declared navigation must resolve — or must not be declared.

**Status:** CR

`buildRowPath` marks a path missing if any placeholder resolves to `undefined` *or empty string*, and `onRow` then returns `{}` — no handler, no cursor, no warning. The row is identical to a working one.

```
if (value === undefined || value === '') { missing = true }
const path = buildRowPath(row)
if (!path) { return {} }   ← silent
```

*Evidence: verified `Table.tsx:35-46`, `:218-222` — found live on builder rows with a hardcoded empty `url`*

### P11 — Never emit an empty string where the widget’s fallback means something else.

**Status:** CR

`Table` renders `-` for any falsy cell, so a deliberately blank cell reads as “no data” rather than “not applicable”. Emit `U+00A0` when blank is the content.

*Evidence: verified `Table.tsx:178`*

### P12 — Nothing looks interactive unless it is.

**Status:** CR

Inert panel-header icons with button fill and hover, and non-functional tags, were both filed. Either give it an action or render it as plain, unboxed decoration.

*Evidence: #69 §0.8 · #69 §0.9*

### P13 — Status vocabulary is Kubernetes-native, and green means healthy.

**Status:** CR

`NotReady`, `NotSynced`, `Unhealthy` — never invented synonyms. A status colour is computed, never a literal: a hardcoded colour beside a branching label is how a failed state renders in the same tint as a queued one.

*Evidence: #56 §0.2 · #78 §0.6 · see C11–C13 for the component-side pipelines*

### P14 — Status indicators are exception-only.

**Status:** CR

Show a marker for the state needing attention. The healthy default renders nothing — a badge on every row hides the one row that matters.

*Evidence: consistent with #72 §0.6 · `FreshnessBadge` verified compliant*

### P15 — No emoji in titles, headings or status text.

**Status:** CR

*Evidence: #69 §0.3 — the same emoji reappeared twice more on that page*

## Words

### P16 — An error says what failed and what to do next. It never apologises or fills space.

**Status:** gap → **fixed**

`useCatchError`'s app-wide default no longer apologises. It read *"Ops! Something didn't work" / "Unable to complete the operation, please try later"* — apologetic, non-actionable, misspelled, and reached from every data-fetching widget plus Auth and Login, so it was the string users hit most. Now: *"The request did not complete" / "Try again. If it keeps happening, check your connection and permissions for this resource."*

The house style is otherwise consistent and good — four widgets pair a title with a specific description, Login says *“Wrong username or password, try again with different credentials”*, the voice path names the provider and the retry window.

One string breaks it, and it is the one users hit most: `useCatchError` is the app-wide default for any unrecognised error — reached from every data-fetching widget, plus Auth and Login — and reads *“Ops! Something didn’t work” / “Unable to complete the operation, please try later.”* Apologetic, non-actionable, and misspelled.

*Evidence: verified `useCatchError.tsx:20-21` vs the pattern in `Button.tsx:27`, `Card.tsx:67`, `Form.tsx:376`, `ListView.tsx:75`*

### P17 — User-facing copy never leaks implementation vocabulary.

**Status:** gap → **fixed**

Two strings stopped using our vocabulary for the reader's situation. *"The widget does not exist"* → *"This part of the page could not be loaded"* — a reader is looking at a page missing a piece, not at a widget. And the Form's `Submit action type is not "rest"` → *"This form is not configured to submit. Ask whoever maintains this page."*, because `type !== 'rest'` is a chart-authoring mistake the person at the form cannot fix; the detail stays in the console for whoever can.

Rendered to end users today: *“The widget does not exist”*, *“does not have a status specification”*, `Submit action type is not "rest"`, and raw `resourceRefId`s inside error descriptions. A reader manages alerts, not Alert CRs.

*Evidence: verified `WidgetRenderer.tsx:161,167,199` · `Form.tsx:386`*

### P18 — A confirm button names the outcome it confirms.

**Status:** gap → **fixed** — **residual:** the HITL approval pair is exempt in practice

> **2026-09-15 reconciliation.** The transition above is real but over-claimed: a live counterexample remains. `ui/src/components/Autopilot/AutopilotRail.tsx:223-224` — `Approve` / `Deny` name the act, not the outcome, on the live kagent gate. Verified by an adversarial pass whose brief was to refute the closure, not to confirm it — 15 of 18 markers examined failed that way, which is the direction that matters, since a rule marked fixed is a rule nobody re-checks.

The one HITL gate every mutating write passes through now names its verb: *"Confirm delete"*, *"Confirm create"*, *"Confirm 4 writes"*. `VERB_INTENT` — the same map the modal body already renders — is exported from `BlastRadiusConfirm` and imported by `confirmModalProps` rather than restated, so the button and the body cannot drift.

`confirmModalProps.ts` is documented as *“the ONE HITL gate every mutating write passes through”* — and hardcodes `okText: 'Confirm'`, even though `BlastRadiusConfirm`’s `VERB_INTENT` map already knows whether this is a create, update, replace or **delete**, and shows it in the body. The sibling publish gate does it correctly with *“Confirm destination”*.

On a platform whose whole premise is that blast radius is visible before you commit, the button should say the verb.

*Evidence: verified `confirmModalProps.ts:63,66` vs `publishTargetForm.tsx:125-126`*

### P19 — Truncated text always carries its full value on hover.

**Status:** gap → **fixed**

Both violators now carry their full value on hover: `CommandPalette` result titles and the Projects `Select` labels. The Select needed care — `label` is a `ReactNode`, so the title is set only when it is actually a string; `String()`-ing a node yields `[object Object]`, which is worse than no tooltip.

Six compliant instances make this real house convention — Breadcrumb, Notifications, Table, Card, ListView, and the rail’s evidence rows. Two live violators: `CommandPalette` search results and the Projects `Select`, both truncating arbitrary-length names with no `title` or tooltip.

*Evidence: verified `CommandPalette.tsx:137-138` · `Select.tsx:128,144`*

> **2026-10-19: one-line list rows are a choice a CR can make, and they keep the rule.** A Listy's
> `itemTemplate.ellipsis` puts a default row's title and sub-line on one line each, through antd
> Typography's `ellipsis` with its tooltip, so the full text is always one hover away. Added for the
> composition-detail page, whose incidents were titled by their whole root-cause sentence and whose
> events by the whole backend error.

### P20 — Error titles are sentence case.

**Status:** minor → **fixed**

`'Internal Server Error'` → *"The server hit an unexpected error"*: sentence case like its siblings in the same function, and it says what happened rather than echoing an HTTP status name.

`'Internal Server Error'` is the one Title-Case outlier, sitting in the same function as sentence-case siblings.

*Evidence: verified `useCatchError.tsx:33`*

## Forms

### P21 — Required fields render up front; optional fields collapse under “Advanced” but stay mounted.

**Status:** holds

Partitioned on `schema.required`, with `forceRender` so collapsed fields still register, validate and submit. Codified so a future change doesn’t unmount them instead of hiding them.

> **2026-10-14: no Advanced when nothing is required.** The collapse sets optional fields apart
> from required ones. In a container with no required field there is nothing to set them apart
> from, and the collapse was the whole container: a list row the person had just added (authn's
> `ingress.hosts` → “hosts 1”) opened as an empty card holding one closed “Advanced · 2 settings”,
> one more click per level of nesting, and an all-optional section (Ingress) showed only that bar.
> Such a container renders its fields open. A container with at least one required field is
> unchanged.

*Evidence: verified `SchemaFields.tsx:150-186`*

### P22 — A control’s width matches its semantics.

**Status:** holds

Selects, number inputs and JSON editors stretch to the column; a boolean `Switch` keeps its natural size. The one control with no width and no placeholder opinion is the plain string `Input`.

*Evidence: verified `SchemaFields.tsx:48-64`*

### P23 — Form actions: draft left, Cancel and primary grouped right, primary last.

**Status:** holds

Consistent with P6 and C18. A gated primary is rendered visibly disabled rather than merely losing its cursor.

*Evidence: verified `Form.tsx:63-110` · `Form.module.css:24-41`*

### P24 — A label sits above its control at full width.

**Status:** landed

Every schema field gets `labelCol`/`wrapperCol` span 24 unconditionally, with the fix citing its issue by number — this was #54 §0.4’s label-overlap bug.

*Evidence: verified `SchemaFields.tsx:126-137`*
