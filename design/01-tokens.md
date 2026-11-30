# Layer 1 — Tokens

The values here are correct and the light/dark parity is structurally guaranteed. What is missing is *adoption*: four of these ten rules describe a token that exists and is not used.

### T1 — Colour comes only from `color` / `colorDark`. Never a hex literal.

**Status:** holds — and now at zero across `ui/src`, not just `ui/src/widgets`.

> **2026-11-10 — the CRs, too: enforced by the composition lint's `hex-colour` rule.** `ui/src` was at
> zero, but the portal chart computed 46 hex literals into table cells, in `widgetDataTemplate`
> expressions and RESTAction jq (`sevColor`, `resultColor`) where no rule looked: antd v4's
> `#8c8c8c` / `#cf1322` / `#d48806`, and one "Ask Agentiko" cell in the retired Krateo blue
> `#11B2E2`. A hex is one value in both modes; `#595959` was under AA on the dark panel. The Table
> also painted a text cell's `color` as raw CSS, so even a palette NAME there rendered as the CSS
> keyword (`gray` = `#808080`, `primary` = nothing). It now resolves a palette name through
> `getColorCode` per mode and passes anything else through, so a chart can move to names before
> and after the release alike. Chart kinds stay exempt: a G2 mark `style` has no palette name yet.

The four that remained outside the widget tree were both worth fixing on their own merits, which
is the argument for the rule rather than an application of it:

- `Login.module.css` set `color: #ffffff` three times on the marketing panel. White was *correct*
  there — the login gradient is theme-INVARIANT (`menubgstart`/`menubgend` are identical in
  `color` and `colorDark`), so a theme-aware text token would put dark text on a dark ground in
  light mode. The fix was a token that is invariant for the same reason: `onmenubg`, measured at
  7.15:1 and 14.05:1 against the two stops.
- `Form.module.css` set `color: #ccc` on a non-interactive anchor label. That measures **1.61:1**
  on a light ground — far below AA's 4.5 for body text, so the label was very nearly invisible in
  light mode. `faint` is the de-emphasised-text token and is contrast-checked: 5.10:1 / 4.94:1.

So one hex was a missing token and the other was an accessibility defect wearing the same clothes.
A hex literal hides which it is; a token cannot.

Verified by sweep: all 168 files under `ui/src/widgets` contain exactly one hex literal, and it is inside a comment. Light/dark parity is enforced by the type system — `colorDark: Record<keyof typeof color, string>` rejects both missing and extra keys, so the two key-sets cannot drift.

*Evidence: #49 · #52 · verified `tokens.ts` `color.onmenubg` / `colorDark.onmenubg`*

### T2 — Density comes from the antd component overrides — for the 15 widget kinds those overrides actually cover.

**Status:** partial → enforced → **holds** — the T2 baseline is empty

> **2026-10-05: the display group closes T2** (`Breadcrumb, Descriptions, Image, QRCode`).
> Breadcrumb (which also themes the shell's own `components/Breadcrumb`) and Image restate what
> compactAlgorithm derives. Descriptions' `titleMarginBottom` was 18px (antd's 20, compacted), off
> the spacing scale; it is now `spacing.md`. QRCode is the third documented opt-out: antd's
> `QRCodeComponentToken` is empty. Measured live on the blueprint detail page, the shell
> breadcrumb and both bordered Descriptions did not move a pixel.
>
> **Where T2 ended:** the 19 candidates became 16 `buildComponents` entries (Form; the six form
> controls; Divider, Flex, Layout; Alert, Badge, Result; Breadcrumb, Descriptions, Image) and three
> documented opt-outs (Row, Col, QRCode), across five PRs. A new antd-wrapping widget now has to do
> one or the other before CI passes.

> **2026-10-05: the feedback group is off the list** (`Alert, Badge, Result`). Alert and Badge
> restate what compactAlgorithm derives (paddings 4/12/16, badge marks 5/12/18, text 10 =
> `label-xs`). **Result's title was 20px, a size the one type scale does not have**, and Result is
> everywhere: Page404, Auth, Login, the widget error states, the empty Builders. Nearest role: `h3`
> (22). antd sizes that take a number now read the canonical roles through `textPx()` in
> `tokens.ts`, so they follow the scale instead of restating it.

> **2026-10-05: the layout group is off the list** (`Col, Divider, Flex, Layout, Row`).
> - **Layout** had the loudest finding of the T2 sweep: antd's defaults are off-brand and
>   off-grid. Header and sider were antd's navy `#001529`, the header 56px tall with `0 43.75px`
>   padding, the footer `21px 43.75px`. `Layout.module.css` repaints the regions it classes, so the
>   portal never showed the navy, but antd's own rules still ran underneath (the header's
>   line-height was 56px inside a 64px box) and any unclassed region would have shown them. The
>   theme now says what the CSS says. Measured live, header contents did not move.
> - **Flex and Divider** restate what compactAlgorithm already derives (gaps 4/8/16, margins
>   16/8/4). `gap: small | middle | large` reads paddingXS / padding / paddingLG, not flexGap*.
> - **Row and Col** are the first **documented opt-outs**: antd's Grid exposes no component
>   tokens, so there is nothing for `buildComponents` to hold. Each carries `// T2 opt-out: <reason>`,
>   which the lint accepts only with a reason. Row's `gutter` now reads `spacing.md`, and its CSS
>   compensation `calc(var(--spacing-md) / -2)`, so the two cannot drift apart.

> **2026-10-05: the form controls are off the list** (`Checkbox, InputNumber, Radio, Slider, Switch,
> Upload`). Measuring them found the reason T2 matters: `compactAlgorithm` turns our controlHeight
> 32 into **28** (and controlHeightLG into 35, controlHeightSM into 21). Input, Select, DatePicker
> and Button restore 32 explicitly; InputNumber and button-style Radios did not, so they sat 4px
> short of their neighbours in the same form. The Slider handle (8.75 / 10.5px) and Upload's
> picture card (89.25px) landed on fractional pixels. All four now carry explicit whole-pixel
> values; Checkbox and Switch restate what they already rendered. `tokens.scale.test.ts` pins every
> input-like control to 32px.

> **2026-10-05: `Form` is off the list.** `buildComponents` now carries `Form: { itemMarginBottom:
> spacing.md, verticalLabelPadding: 0 0 spacing.xsm }`. The first restates antd's compact default
> (16), so nothing moves. The second is the 6px label gap SchemaFields' CSS asked for and **never
> got**: measured on the live portal, its `.field` labels rendered at antd's 4px, because antd's
> vertical-label rule out-specifies `.field :global(.ant-form-item-label)`. A value declared and
> silently overridden is this document's thesis in miniature, and the reason density belongs in the
> theme rather than in a stylesheet racing antd's selectors. Every vertical label now gets 4 → 6px. The `.field` `margin-bottom …
> !important` stays: it is the same value, and the `!important` decides which rule wins when a
> validation message appears, which is behaviour rather than density.

Reworded from an earlier, over-confident version of this rule. `buildComponents` governs **15** antd
kinds: `Button, Card, DatePicker, Drawer, Input, List, Menu, Modal, Progress, Select, Statistic,
Steps, Table, Tabs, Tag`.

> **Re-measured 2026-09-14 — this is the state BEFORE the lint landed, kept because why it drifted is the point.** `ui/src/widgets` holds 46, not 43, so 31 self-style rather than 28.
> Three widgets have been added since this rule was written and none of them added a
> `buildComponents` entry or documented an opt-out — which is the rule below, unenforced. Worth
> stating plainly because it is this document's own thesis: *writing the rule down is necessary and
> not sufficient.* T2 has no lint behind it, and the drift is the predictable result.

**The 31 are not one population, and the distinction is what makes this actionable.** 19 of them
share a name with a real antd component and could take an override today:

> `Alert, Badge, Breadcrumb, Checkbox, Col, Descriptions, Divider, Flex, Form, Image, InputNumber,
> Layout, QRCode, Radio, Result, Row, Slider, Switch, Upload`

The other 12 are charts, composites or have no antd counterpart at all, and are **legitimate
opt-outs** rather than debt: `BarChart, ButtonGroup, Filters, FlowChart, LineChart, Markdown,
PageHeader, Paragraph, PieChart, RangePicker, Theme, YamlViewer`.

So the real figure is **19 candidates, not 31 defects** — and `Form` is the one to do first, both
because it hand-rolls 19 padding/margin and 5 font-size declarations with no theme backing and
because it is the most CR-authoring-critical widget in the set.

**Rule:** a new widget either adds a `buildComponents` entry or documents why it opts out, as a
`// T2 opt-out: <reason>` line in the widget's own source (the lint ignores one without a reason).

**Now enforced** — `lint-css-tokens.py` rule `widget-theme-coverage` (T2) diffs the `ui/src/widgets`
listing against the theme object and gates on a baseline of the 19, so a *new* antd-wrapping widget
without an entry fails CI while the existing debt burns down. A widget counts as antd-backed only if
it imports its own namesake (`Alert as AntdAlert` in `widgets/Alert`), which is what keeps the 12
composites silent without a hardcoded exemption list that would rot as antd grows.

The lint's 19 were derived independently of the hand count above — by import inspection rather than
by matching names against a list of antd's exports — and agree exactly, which is the only reason to
trust either number.

*Evidence: verified `tokens.ts:363-410` vs the widget directory listing · this is why #54 §0.5 and #72/#76 had to be fixed as one-offs*

### T3 — One type scale, and it must be the one that is used.

**Status:** severe → swept → one scale → **holds** — no raw size left, and antd's headings are on the scale

> **2026-10-13: `strong` is bold again, not a page title.** The note below made `strong: true` one
> of two routes to a 30px page title. P25 has since put every page title in a `PageHeader`, so the
> only `strong` Paragraphs left in the portal were section labels — “Audit log” under Settings, the
> Observability tabs' section names — each drawn as large as the page title above it, which a
> page-by-page check of the live portal found and no lint did. `strong` is antd's word for bold
> (C25), so it now means that: bold, at the body size, which is the weight a panel title already
> has. A heading inside a page is `level: N`.

> **2026-10-06: the last two values, and what they were hiding.** `Paragraph`'s strong title (26px)
> was a page title, and measuring it against the other ways to write one showed the real defect:
> antd's headings were all off the scale (compacted to 32/26/20/16/14), so a page title rendered at
> **32px** from `PageHeader` or `level: 1` and at **26px** from `strong: true` — one role, two sizes,
> neither on the scale. In the portal chart that is 21 strong titles, 4 `level: 1` and every
> PageHeader. Now a page title is `h2` (30) on every path: Typography's `fontSizeHeading1..5` are
> h2 / h3 / h3 / h4 / body (a heading never drops below body text), scoped to Typography so nothing
> else that reads the global heading tokens moves. `ListView`'s `0.85em` chip count was 10.2px of a
> 12px label: `label-xs`, named. The CSS baseline is empty.

> **Retired 2026-10-01.** All 50 legacy references moved to `--krateo-text-*` and `tokens.ts` no
> longer emits the scale. 12/18/30 mapped exactly (caption / body-lg / h2); 14, 16 and 24 had no
> canonical role and were **rounded by role** — 14→`body-sm` (13), 16→`body` (15), 24→`h3` (22) —
> a deliberate 1–2px visual change, including the `Paragraph` widget's body text in every portal.
> The lint rule `legacy-type-scale` now fails on any reference to the old names, *including as a
> `var()` fallback*, which would otherwise render and pass `font-size`. Inline TSX `fontSize`
> literals are at zero too (`ui/src/theme/inlineStyleTokens.test.ts`). Two raw values remained in the
> CSS baseline and were judgement calls; both are resolved in the 2026-10-06 note above.
> The figures below are the state before this, kept for the history.

> **Corrected — the figures below were badly out of date, and in the direction that flatters
> nobody: this rule described a sweep as un-started that had substantially happened.** It claimed
> the canonical scale had "zero consumers anywhere" and that "95 of 140 declarations bypass both".
> Measured today across `ui/src`: **140 `font-size` declarations, 91 on the canonical
> `--krateo-text-*` scale, 43 on the legacy `--font-size-*`, and exactly one raw px value**
> (`Paragraph.module.css`, `26px`, which is one of the two entries in `design/lint/css-baseline.json`).

Two scales still ship side by side, and the legacy 6-step `--font-size-*` still has 43 consumers, so
the retirement is unfinished. But the canonical 12-role scale from
[#49](https://github.com/krateo-platformops/frontend/issues/49) — `text-display:64` … `text-body:15`,
emitted as `--krateo-text-*` — is now the majority scale, and the lint holds the line at a baseline
of 2.

**Twenty of those 91 were dead until recently**, and are the reason this rule is worth re-reading
rather than just re-counting. They named `--text-body`, `--text-body-sm`, `--text-caption`,
`--text-body-lg` and `--text-label-xs` — the role names *without* the `--krateo-` prefix, which
nothing defines. Each was dropped at computed-value time and the element silently inherited its
parent's size. They passed the T3 gate because `var(` was a blanket exemption that never checked
whether the referenced property exists. The gate now resolves every reference against the properties
`tokens.ts` actually emits.

*Evidence: measured across `ui/src` · the legacy scale is emitted from `typography.size`, the
canonical one from the `KRATEO_BASE` text roles, both in `tokens.ts` · extends #54 §0.7*

### T4 — Spacing resolves to `var(--spacing-*)`; a raw value must equal one of 4 / 8 / 16 / 24 / 32.

**Status:** severe → **fixed, and now a plain gate** — **residual:** the raw-value carve-out still leaks

> **2026-09-15 reconciliation.** The transition above is real but over-claimed: a live counterexample remains. `ui/src/pages/Login/Login.module.css:22` — `padding: clamp(var(--spacing-xl), 6vw, 80px)` carries a raw `80px` outside the stated set, in a file the lint does scan. Verified by an adversarial pass whose brief was to refute the closure, not to confirm it — 15 of 18 markers examined failed that way, which is the direction that matters, since a rule marked fixed is a rule nobody re-checks.

Swept to zero: `spacing` 106 → 0 and `gap` 22 → 0 across `ui/src`, one commit per file so any single rounding reverts alone. The rule applied throughout was *snap to the nearest step; where a value sits exactly between two steps, round up* — no value moved by more than 4px. `lint-css-tokens.py` now runs with an empty baseline for both rules, so this is enforced rather than tracked.

Two exemptions were added along the way, both because the rule was asking the wrong question: a NEGATIVE margin is an offset, not spacing (the screen-reader-only idiom needs its `-1px`), and a value made only of `0`/`auto` is not a length at all (`margin: auto 0` was the last "violation" standing).

**30 of 225** padding/margin declarations use the token; **35 of 104** `gap:` declarations do. So 195 and 69 respectively are hardcoded — 87% and 66%. And the raw values don’t cluster on the scale: the most common are 12, 10, 7, 6, 2, 5px.

> **Corrected.** An earlier version of this rule said `gap:` was "69 of 69 hardcoded — never used once". That was wrong: 35 declarations do use the token, including seven in `Card.module.css` alone. The adoption gap is real and large; it is not total, and overstating it made the rule easier to dismiss than the true figure deserves.

*Evidence: verified `tokens.ts` `export const spacing` · worst offenders `AutopilotRail.module.css` (59), `Form.module.css` (19), `Select.module.css` (10)*

### T5 — Line-height is a role scale, and cross-font baseline drift is corrected at the font metrics.

**Status:** gap → **resolved by removing the mechanism**

> **Decided (Diego): retire the second family.** The drift this rule is about is Barlow Condensed's
> ascent/descent against Inter's baseline. Rather than correct for it with `ascent-override` /
> `descent-override`, the display role now uses Inter — the same family as body — so there is no
> second set of metrics to drift against. Display is carried by size, weight and tracking instead.
>
> The alternative considered and rejected was a fifth per-component patch. The symptom had already
> been patched four times (`#78 reiteration 4` is written into `Paragraph.module.css`), which is
> the signature of treating a symptom; each round cost a report-and-fix cycle and none of them
> touched the cause.
>
> **One judgement call**, recorded because it is the only non-mechanical part: the title
> `line-height` was `1.1`, chosen for Barlow Condensed's condensed line box. That is too tight for
> Inter, so both title paths (`strong: true` and `level: N`) are now `1.2` — the standard heading
> ratio for the family in use, and the same value on both paths so a title does not change height
> depending on which path rendered it.
>
> Also removed: `Barlow+Condensed` from the Google Fonts `@import`, which is one fewer font file on
> every page load.

> **2026-11-06 — the face is Syne (T11).** `family` and `display` are both Syne, Agentiko's text
> face, with Inter as the first fallback; still ONE family for text and display, so the mechanism
> this rule removed does not come back. Mono stays JetBrains Mono for data: Syne's "1" and "0" read
> as "ı" and "o", which ids, versions and counts cannot afford. TEXAR, Agentiko's headline face, is
> deliberately not used.

> **2026-11-11 — two families again: Inter for body, Syne for display.** The product owner approved
> the login and sidebar redesign, which puts body text, labels, inputs, tables and the menu back in
> Inter: at 12–14px Syne's wide letters took 10–15% more width, and narrow sidebar labels and
> table columns paid for it. Syne keeps the display role only, which means page titles (PageHeader,
> ScreenHeader, a heading Paragraph), the sign-in heading and the agent rail's titles. Stat values
> are data and moved to Inter, because Syne's figures read "42" as "4²".
>
> This brings back the second set of metrics this rule removed, so it has a condition: display
> text never shares a baseline with body text. A title has its own line, and the PageHeader's
> title row centres its tags rather than baseline-aligning them. The visual harness now loads Syne
> from @fontsource; before, it photographed every title in Inter. `layout.spec.ts` (P26: actions
> centred on title and subtitle) passes with Syne loaded, `typeface.spec.ts` reads the face each
> kind of text resolves to, and `typography.test.ts` pins the tokens and the title rules.

The `typography` export has `family`, `display`, `mono`, `size`, `weight` — and **no `lineHeight` keys at all**. 32 hardcoded `line-height` declarations exist across 10 distinct values.

The root cause [#86](https://github.com/krateo-platformops/frontend/issues/86) identified — Barlow Condensed’s ascent/descent against Inter’s baseline — is untouched: `ascent-override`, `descent-override` and `@font-face` return **zero hits repo-wide**. Both visible symptoms were patched per-component instead; the mechanism that produced them is unchanged and will produce more.

*Evidence: verified `tokens.ts` `export const typography` · `Paragraph.module.css` still carries a hand `line-height: 1.1` citing “#78 reiteration 4”*

### T6 — Viewport breakpoints come from one shared token.

**Status:** gap → **corrected: this is a ratchet, not debt**

The original entry read as work to be done. It is not, and the lint says so in its own docstring: **CSS custom properties are not permitted inside an `@media` condition**, so "use the token" is unimplementable here. What `rule_breakpoint` does instead is stop a SIXTH value appearing — the five that exist (1024/640, 1180/960, 768) sit in the baseline and a new one fails.

Consolidating those five onto a scale remains a real improvement and a real design decision, because each one is a layout collapse point somebody chose. It is not token debt.

No breakpoint token exists. Four components each invent their own — 1024/640, 1180/960, 768 — **no two sharing a value**, and nothing documenting which is the tablet or mobile line.

*Evidence: verified: `tokens.ts` exports no breakpoint · `AutopilotRail.module.css:112,118` · `CommandPalette.module.css:28,44` · `Login.module.css:112`*

### T7 — Every semantic colour pair used for real text is pinned by a contrast test.

**Status:** active failure → fixed → **re-opened by the November audit**, the primary wash fixed

> **2026-11-11 — the wash is gone.** A product-owner review found the wash itself failing as a
> control: 1.21:1 (dark) and 1.29:1 (light) against the panel, so the primary action read as
> disabled. The primary button is antd's own solid fill now: `#9E00FF` under white in light, and
> `#A86BDC` (antd's dark paint of the `#C27AFF` seed) under the `#120E1A` ink in dark. Two derived
> state steps failed their label and take the brand's step instead: light hover `#8700DB` (antd's
> `#B429FF` is 4.47:1 with white) and dark pressed `#B35CFF` (antd's `#8556AD` is 3.56:1 with the
> ink). The test pins label-on-fill and fill-vs-surface for every state, in the portal and inside
> an agent surface, and `visual/primaryButton.spec.ts` reads the painted pairs in Chromium. The
> note below describes the wash as it was.

> **2026-11-10 — pin the pair that is DRAWN.** The [WCAG audit](audits/x4-wcag21aa-2026-11.md)
> (C2) found the primary button's label at 3.6–4.2:1 in light mode: this rule pinned the primary on
> white, and the portal never draws that pair — a primary button is the primary's label over a
> 14 / 22 / 28% wash of itself. The label is now the primary mixed 72% toward black in light
> (`#7200B8`, the brand's accentActive, 5.9–6.8:1) and 85% toward white in dark (`#CB8EFF`,
> 4.8–7.3:1; the bare tint was 4.3:1 on the pressed wash, which the audit did not measure). The test
> composites the wash from the percentages in `index.css` and checks every step on both grounds.
> Still open from the same audit: antd's derived text tokens (C1) and the tag, chip and code
> colours (C4) — [backlog](audits/x4-remediation-backlog-2026-11.md) items 2 and 13.

> **Resolved since this rule was written.** `faint` is now per-mode (#6E6E6E light / #8A8A8A dark), ≥4.68:1 on every surface in both modes, and the suite is table-driven over all 24 text×surface pairs. Landed in PR #195; verified failing on the old value before restoring.

`tokens.contrast.test.ts` pins exactly one pairing — the primary button. Computing the rest from shipped hex found a **live WCAG AA failure**: `color.faint` = `#7A7A7A`, the one greyscale key identical in both modes, is used at 12–14px in seven places in `CommandPalette.module.css`.

| Surface | Ratio | AA normal (4.5) | AA large (3.0) |
|---|---|---|---|
| on `panelbg` #FBFBFB | 4.15:1 | FAIL | pass |
| on white | 4.29:1 | FAIL | pass |
| on dark #141414 | 4.29:1 | FAIL | pass |
| on `background` #F5F5F5 | 3.94:1 | FAIL | pass |

It passes at large sizes, so the fix is either darkening the token or restricting it to ≥24px. A table-driven test over every declared semantic pair would have caught this by construction.

*Evidence: independently recomputed · `tokens.ts:45` and `:93` both `#7A7A7A`*

### T8 — No two palette keys share a value without a documented reason.

**Status:** ungoverned → **both halves closed** — the silent fallback is lint-enforced, and `info` is no longer the interaction blue

> **2026-11-30 — one CR colour vocabulary (frontend#805).** A CR names a colour from
> `ui/src/schemas/color.schema.json`, which every colour enum copies verbatim (`validate-schemas`):
> the roles `success warning error info primary`, the neutrals `gray faint`, and the categories
> `green orange red blue violet cyan magenta olive slate`. A role and a hue may share a value
> (`green`/`success`, `orange`/`warning`, `red`/`error`, `slate`/`info`): one names a meaning, the
> other a category, and that is this rule's documented reason. `gold`, `amber`, `teal` and
> `darkBlue` are retired, accepted until the portal moves off them; `darkBlue` now resolves as
> `blue` in each mode, so the trap described below is closed. An unknown name draws `gray` with a
> console warning, no longer the near-black ink. Every vocabulary name is pinned at 4.5:1 as text
> on the panel, the page ground and a Tag pill's tint (now 7%), in both modes: light `cyan`
> `#0C7C72` and `olive` `#697400`, dark `violet` `#A167E0` moved to pass. The
> `--krateo-color-status-info*` tokens, still the brand blue, now follow this rule's slate. Chart
> series 01 is `blue` (the Agentiko blue), so a `colorMap` naming it agrees with an auto-assigned
> first series; series 04 takes the retired Krateo blue, which keeps the first five series as far
> apart as before.

> **The consequential half is fixed.** `info` was `#05629A` light / `#2FBFE6` dark — **identical to
> `primary` in both modes** — so an informational Alert was pixel-identical to a primary Button and
> colour alone could not separate "status" from "interactive". Users learn blue means clickable; an
> info banner in the same blue teaches them to click something inert.
>
>     info   light  #05629A -> #5F7285      dark  #2FBFE6 -> #8496AD
>
> The interaction blues cluster at hue 193–203 (`#11B2E2`, `#2FBFE6`, `#05629A`) and `info` had to
> leave it. It lands at hue ~210 but heavily desaturated, so it reads as blue-grey rather than as a
> control — an info Alert is now visually SUBORDINATE to a CTA, the correct hierarchy for
> information. Measured on the grounds it renders on: light 4.80 on the panel / **4.55 on the page
> background**, dark 6.09 on the panel. All clear AA for body text; the 4.55 is the thinnest margin
> and is **pinned by a test**. Two candidates were rejected on measurement, not taste: a new indigo
> (5.72/7.02, but a new brand colour is a bigger ask than a key already owned) and `violet`, which
> **fails AA at 3.87 on the dark panel**.
>
> The load-bearing assertions are not the contrast ones — they are `info !== primary` in both modes
> and `info` matching none of the three interaction blues. Every contrast test would still pass if
> someone pointed `info` back at `primary`.
>
> **Residue, stated rather than hidden:** `info` now equals `slate`, so the palette gains a synonym
> pair — cosmetically what this rule complains about. Harmless: `slate` has zero consumers, and
> `slate` is the colour's NAME while `info` is its ROLE. If they ever need to diverge, `info` moves.

37 keys resolve to 25 distinct values in light mode. `warning = orange = amber = gold` is a four-way synonym; `success = green`, `error = red`, `accent2 = cyan = teal`.

Two consequences worth deciding on rather than inheriting:

> **Re-measured 2026-09-14, and the first conclusion was wrong.** The synonym keys look dead —
> nothing in `ui/src` imports `darkBlue`, `amber`, `cyan`, `red`, `green` — so deleting them read as
> free cleanup. They are not dead. `getColorCode(colorName)` resolves a **string from a widget CR**
> against the palette, so these are the CR-facing colour VOCABULARY, not internal constants. The
> charts use `gray`×5, `cyan`×5, `red`×4, `orange`×3, `green`×2 — deleting four of them would have
> turned 14 live CRs near-black.
>
> **Near-black, and silently** — until 2026-11-30: `getColorCode` returned `palette.dark` on a miss,
> with no error, so a typo (`color: blu`), a renamed key or a deleted one rendered as almost-black
> text that read like a styling choice. Since frontend#805 a miss is drawn `gray` with a console
> warning once per name. Either way the rule is **enforced** by the `colour-vocabulary` lint rule,
> which checks a CR's colours against the vocabulary of `ui/src/schemas/color.schema.json` — in
> static `widgetData` (`color`, `colorMap`, any `…Color` slot), in `widgetDataTemplate` expressions
> and in RESTAction jq. It flags the retired names (`gold`/`amber` → `orange`, `teal` → `cyan`,
> `darkBlue` → `blue`) and the `var(--red-color)` alias, which is CSS and not a name (it reached a
> cell's inline style unresolved, and an enum field refuses it); a `style`/`valueStyle` object stays
> CSS and is skipped, as are `{…}` itemTemplate placeholders. 0 violations across the portal charts
> after portal#616. The embedded list is asserted against the real schema by `test_lint`, so an
> upstream change cannot make the rule start rejecting valid CRs.

**The collision that remains, and it needs a brand decision rather than work:**

**`info === primary` in both modes** — so an informational status Tag is pixel-identical to a clickable primary. Colour alone cannot separate “status” from “interactive”.

**`darkBlue` does not follow dark mode.** It equals `info` and `primary` in light, but stays `#05629A` while the other two move to `#2FBFE6`. A token authors reasonably treat as interchangeable silently diverges in one theme.

*Evidence: computed from `color`/`colorDark` in `tokens.ts`*

### T9 — A looping animation respects `prefers-reduced-motion`.

**Status:** inconsistent → **fixed**

> **Fixed** (#205). `FreshnessBadge`'s two pulses — the only unguarded infinite animations in the codebase — now stop under `prefers-reduced-motion`. The dot stays visible: the state is in the hue, not the motion. The rule now gates at zero in `lint-css-tokens`.

Not absent — *inconsistent*. The voice UI guards both its animations correctly and substitutes a static state. `FreshnessBadge`’s genuinely infinite opacity pulse has no guard at all, and it renders on the “refreshing” and “live” states.

*Evidence: verified `FreshnessBadge.module.css:30,44` (unguarded) vs `AutopilotRail.module.css:999,1163` (guarded)*

### T10 — Chrome heights come from `layout.headerHeight` → `--header-h`.

**Status:** holds

The main header and the docked rail previously shared a hardcoded `64px` that matched only by coincidence.

*Evidence: #86 §0.10 — verified `tokens.ts` `export const layout`*

### T11 — The portal wears Agentiko; the agent is set apart by the gradient, and gated by the licence.

**Status:** holds — pinned by `tokens.contrast.test.ts` ("Agentiko — WCAG AA for the primary and the agent's surfaces")

> **2026-11-06 — the whole portal, not just the agent.** Krateo PlatformOps has no brand manual of
> its own; Agentiko has one (*Brand Guidelines — AGENTIKO*, SocialFOX 09/2026). One style is
> maintained instead of two: every install — open source or licensed — wears Agentiko. Until this
> date T11 scoped Agentiko's image to the agent's own surfaces, with the platform in Krateo blue;
> that scoping is retired. The agent is named **Agentiko** in the UI and in the code, and its
> Button role is `intent: agentiko`.

**The style.** `tokens.ts` `color` / `colorDark` and the `--krateo-*` semantic set:

| | light | dark |
|---|---|---|
| primary (text, outlines, the primary button's seed) | `#9E00FF` brand violet — 5.4:1 on white | `#C27AFF` tint — the brand violet is 3.6:1 on the dark panel |
| canvas / surface | `#F7F6FB` / `#FFFFFF` (neutrals with a violet bias) | `#07050C` / `#120E1A` |
| sidebar | black `#141414`, selected item `#9E00FF` under white | black `#000000`, same selected item |
| login panel | the brand gradient `#9E00FF` → `#2213CF` under white | same |
| `blue` (tags, cells, stats) | `#2213CF` brand blue — 11.5:1 on white | `#9C8FFF` tint — the brand blue is 1.9:1 on the dark panel |
| face | Syne for display (page titles, the sign-in heading); Inter for body; JetBrains Mono for data (T5) | same |

> **2026-11-10 — `blue` is the Agentiko blue.** It was still the Krateo blue `#11B2E2` in both
> modes, 2.4:1 on white, so every `color: blue` tag, cell and stat failed AA in light. It now ends
> the brand gradient in each mode (`agentikoBrand.*.gradientEnd`). In light it shares its value with
> `menubgend` on purpose (T8): both are the brand blue. The chart palette is Tier-2 and keeps its
> own blue; the line chart's area fill now reads `chart-cat-01` instead of `blue`, which only
> matched while both were the Krateo blue.

The Krateo PlatformOps logo stays, drawn in the brand lilac `#DCD8F1` on the black sidebar (the
portal chart's `image.brand-logo`). Status colours and Signal Yellow keep their meanings (Tier-2).

**The agent stands apart by the "sfumatura".** With violet everywhere, the agent's own surfaces —
the header toggle, every `intent: agentiko` Button (A4), the licence panel's call to action — are
the only FILLED controls in the brand gradient (`--krateo-color-agentiko-fill-start/-end`,
violet → blue, left → right) under a WHITE label in both modes: the manual puts white on violet,
blue and the gradient, never dark ink (5.4:1 at the violet end, 11.5:1 at the blue end). The rail
marks itself with a 2px gradient band and the gradient monogram. `agentikoBrand` holds these
values; it is not tenant-overridable (a product mark, not a skin).

**The licence gates the agent, not the style.** Licensed = an agent endpoint is configured and the
installer's `AGENTIKO_AVAILABLE` (read through `agentikoConfig`) is not `"false"` (`components/Agentiko/licence.ts`). Unlicensed,
the agent stays visible but locked: the toggle is neutral with a lock and opens the rail on the
"Activate licence" panel (→ https://agentiko.eu/); `intent: agentiko` Buttons are outlined with a
lock and their `?ask=` link opens that same panel. Licensed but unreachable keeps the grey,
non-clickable toggle with its tooltip.

The mark is the brand's own vector monogram (`AgentikoMark`, `currentColor` or the gradient); the
guidelines rule out recolouring outside the palette, rotating, stroking it or adding effects.

*Evidence: verified `tokens.ts` `color` / `colorDark` / `agentikoBrand` · `licence.ts` · `AgentikoToggle.tsx` · `AgentikoLockedRail.tsx` · `Button.module.css`*

**Marks and scoping.** The gradient a MARK draws (the rail band, the monogram, gradient text)
is mode-aware: the brand pair `#9E00FF` → `#2213CF` on light ground, the tint pair `#C27AFF` →
`#9C8FFF` on dark, where the brand violet is 3.6:1 and the brand blue 1.9:1 (`gradientStart/End`).
A FILL is always the brand pair under white (`fillStart/End`, `onFill`), in both modes. An agent
surface re-points `--primary-color` on its own root (`.apRail`, `.apToggle`) and nests
`AgentikoBrandScope` (an antd `ConfigProvider` over `agentikoAntdTheme`) for what antd draws; it
never writes `color.primary`, and the Theme widget does not touch it — a product mark, not a skin.
Signal Yellow keeps its one meaning (Agentiko is EXECUTING) beside it.

> **2026-11-10 — leftover of the 11-03 scoping removed.** A table from the "Agentiko only on the
> agent" version survived below this rule after 11-06 and contradicted it: it gave the dark filled
> label as dark ink `#141414` and kept Syne to the rail's title. Both are retired — white on every
> fill, Syne for every role but data. (Since 2026-11-11 Syne is the display face only; see T5.)

*Evidence: verified `tokens.ts` `agentikoBrand` · `AgentikoBrandScope.tsx` · `icons.tsx` `AgentikoMark`*

---

## The sweep plan (T3 · T4)

Audited 2026-09-12 across the 48 CSS modules. The headline is that **the sweep is not a
substitution** — most hardcoded values have no token to substitute *to*, and that is the finding
rather than an obstacle to it.

### Font sizes — 16 of 92 substitute cleanly

| | count |
|---|---|
| Map directly onto a token (`12px`, `13px`, `15px`) | **16** |
| Off-scale | **76** |
| …of which: the micro-label tier | **52** |

The 52 are `9.5px` ×12, `10px` ×11, `10.5px` ×12, `11px` ×17, and they sit overwhelmingly inside
**uppercase or mono blocks** — 11 of 11, 9 of 12, 11 of 12, 13 of 17. That is the C17 micro-label
idiom: column headers, card eyebrows, status captions.

Two things follow, and together they decide the approach:

- The canonical scale's floor *was* `text-caption: 12px`, so the product's densest typographic tier
  had no token at all. These values were not drift *from* the scale; they were below it.
  **This has since been addressed**: `text-label-sm: 11px` and `text-label-xs: 10px` now exist in
  `tokens.ts`, and the half-steps `xxs`/`xsm`/`smd` were added to `spacing`.
- The four values span **1.5px**. That is not four deliberate tiers — it is one tier that drifted
  because nothing named it.

**Decision: extend, do not round.** Rounding 52 declarations up to `12px` would visibly inflate
every column header and status chip in the product, and would destroy a tier that twelve files
independently converged on — the same twelve that also agreed, unprompted, on
`letter-spacing: 0.08em`. Naming it costs two tokens and makes 52 declarations mechanical.

### Spacing — 49 of 211 are clean

```
6px ×17    12px ×12    5px ×11    2px ×10    10px ×9    7px ×8
```

`6` and `12` are exactly the **half-steps the scale skips**: it doubles 4 → 8 → 16, and a dense
console keeps reaching for what lies between. Adding `2`, `6` and `12` makes 39 more declarations
clean. `5`, `7` and `10` genuinely are drift and should round to their neighbours.

**The number that matters for planning: 85 of the 162 off-scale spacings are multi-value
shorthand** — `2px 8px`, `0 6px`, `8px 10px`. Those are compound, often legitimately asymmetric,
and need per-case judgement rather than substitution. That is where the time goes, not in the
single-value replacements.

### Order of work

1. ~~**Add the tokens first** — ~2 label sizes, ~3 spacing steps.~~ **Done.** Both label sizes and
   all three spacing half-steps are in `tokens.ts` and are consumed across the widget CSS. The
   ordering argument still stands for any future sweep: nothing can be swept onto a scale that does
   not exist yet.
2. **Then the ~91 mechanical declarations**, file by file, against the lint's baseline so each file
   burns down visibly and nothing re-drifts behind you.
3. **Then the shorthand and the one-offs**, which need eyes on each.

The lint (`lint/lint-css-tokens.py`) exists so step 2 can happen incrementally instead of as one
large untestable diff — its baseline shrinks as files are done, and CI catches anything new.

### What this audit corrected

The plan before it was "replace ~305 hardcoded values with tokens", which assumed the tokens
existed. Two thirds of them do not. **Most of this work is a design decision about what the scales
are missing; the replacement is the small part afterwards.**
