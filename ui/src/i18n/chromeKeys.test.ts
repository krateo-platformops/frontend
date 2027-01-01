import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import en from './en.json'
import it_ from './it.json'

/**
 * THE CATALOG AND THE CODE AGREE (issue #317, step 2).
 *
 * The key type already refuses a `t('app.x')` that is not in en.json at compile time. This closes the
 * rest: a key used where the type cannot see it (a key held in a table, built before a call), and the
 * other direction: a catalog entry nothing uses, which a translator would translate for nothing.
 */
const SRC = join(__dirname, '..')

const sourcesOf = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name)
  if (entry.isDirectory()) { return sourcesOf(path) }
  const isSource = /\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')
  return isSource ? [path] : []
})

const KEY = /(['"`])(app\.[a-z0-9]+(?:[.-][a-z0-9]+)*)\1/g

const used = new Map<string, string[]>()
for (const file of sourcesOf(SRC)) {
  // Comments name keys as examples; only code uses one.
  const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  for (const match of code.matchAll(KEY)) {
    used.set(match[2], [...(used.get(match[2]) ?? []), file.slice(SRC.length + 1)])
  }
}

// A diagnostic's message is named by its code, which is passed to `diag('<code>', …)` without the
// catalog prefix (pages/ControllerBuilder/diagnostic.ts); that call is its use.
const DIAG = /\bdiag\(\s*'([a-z0-9]+(?:[.-][a-z0-9]+)*)'/g
for (const file of sourcesOf(SRC)) {
  for (const match of readFileSync(file, 'utf8').matchAll(DIAG)) {
    const key = `app.controller.diag.${match[1]}`
    used.set(key, [...(used.get(key) ?? []), file.slice(SRC.length + 1)])
  }
}

const catalog = new Set(Object.keys(en))
/** The help text of a CRD field: `app.marketplace.install.crd.<Kind>.<path of the field as the CRD spells it>`. */
/** The name of a break-glass phase or an access-review phase, decision, expiry or outcome, as the controller writes it (capital first letter, `InReview`): `app.breakglass.phase.<Phase>`. */
const BREAKGLASS_PHASE_KEY = /^app\.(breakglass\.phase|access-reviews\.(phase|decision|on-expiry|outcomes-table\.outcome))\.[A-Z][A-Za-z]+$/
const CRD_HELP_KEY = /^app\.marketplace\.install\.crd\.(?:CompositionDefinition|ControllerProfile|KubernetesTarget)(?:\.[A-Za-z][A-Za-z0-9]*)+$/

/**
 * Keys that shipped and that the code no longer uses: a released key is never deleted or reworded, so a text the design
 * replaced keeps its old entry, listed here with what replaced it, until a release removes it on purpose.
 */
const RETIRED_KEYS = new Set([
  'app.shell.notifications.showing-recent-older',
  // Agentiko's context line no longer counts the widgets in the line: the count is in the tooltip (context.hide-with-count), the line is context.sees-page.
  'app.agentiko.rail.context.sees',
  'app.agentiko.rail.context.hide',
  // A notification row without a type shows no tag any more; and its "can't open" line has the page wording.
  'app.shell.notifications.type-unknown',
  'app.shell.notifications.row-unavailable',
  // The header's search trigger says the palette's own placeholder (app.shell.palette.input-placeholder), and the theme switch has one name,
  // its tooltip text (switch-to-dark / switch-to-light), so neither of these is read any more.
  'app.shell.search.placeholder',
  'app.shell.theme-toggle.aria',
  // The header pill no longer says "out of credit": the notice above the chat input says it, with why and until when.
  'app.agentiko.rail.out-of-credit',
  // The Agentiko panel's first-resource starter, its greeting, its layout note and its reload sentence and its chat composer placeholder were reworded under new keys.
  'app.agentiko.rail.chat-input.note',
  'app.agentiko.rail.chat-input.placeholder',
  'app.agentiko.history.row-meta',
  'app.agentiko.rail.credit.text.renewed',
  'app.agentiko.rail.empty.text',
  'app.agentiko.rail.starter.first-resource',
  // The sign-in page's first wordings: released, so their text stays for a chart or an older frontend that names them; the code uses the new keys.
  'app.auth.login.need-access',
  'app.auth.login.request-account',
  'app.auth.second-factor.refused',
  // The sign-in-again window says what the sign-in page says (app.auth.login.wrong-credentials.*): its own sentence is no longer read.
  'app.shell.session-resume.wrong-credentials',
  // An answer with no sign-in method offers Retry under app.auth.login.no-way-in.*; the first wording of that page stays.
  'app.auth.login.no-methods.title',
  'app.auth.login.no-methods.subtitle',
  // A write whose confirmation does not come is said in the form or in a notice, and a value that does not match its pattern is
  // told what to type: neither of these two texts is read any more.
  'app.common.actions.event-timeout',
  'app.widgets.form.rule.pattern',
  // What may be out of date is said with one short sentence (app.widgets.stale-serve.here-text), without a reason.
  'app.widgets.stale-serve.text',
])

/**
 * KEYS THE FRONTEND CODE NEVER NAMES, BECAUSE A PORTAL CHART DOES.
 *
 * A chart's widget names its static text by `<field>Key` beside the English literal (issue #317 Shape A),
 * and the frontend resolves it from this catalog (WidgetRenderer). Nothing in ui/src spells such a key,
 * so "no key the code does not use" cannot hold for it. Each prefix below belongs to one chart and
 * is listed with its owner; a key under it is checked for what it can be checked for here (named per
 * the scheme, and translated into every language), not for a use the code does not have.
 */
const CHART_KEY_PREFIXES = [
  // The portal chart dashboard-page.
  'app.dashboard.',
  // The portal charts of X2 step 3, batch C: compositions-page, access-requests-page, incidents-page,
  // blueprints-page, alerts-page, service-desk-page and audit-page.
  'app.compositions.',
  'app.access-requests.',
  'app.incidents.',
  'app.blueprints.',
  'app.alerts.',
  'app.service-desk.',
  'app.audit.',
  // And blueprint-onboarding-page.
  'app.blueprint-onboarding.',
  // The portal chart observability-page.
  'app.observability.',
  // The portal chart reviews-page.
  'app.reviews.',
  // The saas charts krateo-tag-governance and krateo-access-reviews (their pages, tables and forms).
  'app.tag-governance.',
  'app.access-reviews.',
  // The break-glass access page and its forms.
  'app.breakglass.',
  // The portal chart settings-page.
  'app.settings.',
  // Sentences for a form when what it depends on changed
  'app.common.read-first.',
  // The texts of the three Builders the portal chart ships (name, start form, guide), each named by a `<field>Key` in the Builder CR.
  // Not `app.builder.` whole: the frontend's own builder screens use app.builder.host and app.builder.workbench.
  'app.builder.portal.',
  'app.builder.blueprint.',
  'app.builder.controller.',
  // The portal chart public-pages: the request-access form an anonymous visitor fills in.
  'app.public.',
  // The portal chart resources-page.
  'app.resources.',
  // The portal chart search-page.
  'app.search.',
  // X2 step 3, batch B: the portal charts portal-agents, builders-page, clusters-page, marketplace-page and portal (the shell).
  'app.agents.',
  'app.builders.',
  'app.clusters.',
  'app.groups.',
  'app.marketplace.',
  'app.portal.',
  // The platform status page, a chart from another repository.
  'app.platformstatus.',
  // The showback pages' navigation label, named by the page chart's nav annotation.
  // The rest of the showback texts (the admin and tenant pages, their forms and tables) come from a chart from another repository, named by its widgets.
  'app.showback.',
  // The announcements notices (display slot and the form that writes them), a chart from another repository: the code never spells these keys.
  'app.announcements.',
  // The saas chart krateo-capability-roles (the Capabilities & roles admin page and its two create pages).
  'app.capabilities.',
  // Text emitted by a portal helper that several charts copy byte-identically (e.g. _blueprint-contents.tpl),
  // so one key set serves every chart that includes it.
  'app.shared.',
  // The name of a gated action (step-up), named by `labelKey` in the platform's gated-actions list: the code reads whatever key the list names.
  'app.stepup.action.',
  // The Alert that takes the place of a form whose definition could not be read (portal.formUnread), shared by the charts that include it.
  'app.common.form-unread.',
  // A sign-in strategy's label, named by an authn config (`graphics.displayNameKey` on the OIDCConfig of a
  // parent-SSO child), resolved by utils/strategyLabel: the code never spells it. Listed whole, one by one.
  'app.auth.social-login.krateo-account',
  'app.auth.social-login.sign-in-with',
] as const

const isChartKey = (key: string): boolean => CHART_KEY_PREFIXES.some((prefix) => key.startsWith(prefix))

describe('the app message catalog', () => {
  it('finds keys to check: neither walk silently matched nothing', () => {
    expect(used.size).toBeGreaterThan(100)
    expect(catalog.size).toBeGreaterThan(100)
  })

  it('has every key the code uses', () => {
    expect([...used.keys()].filter((key) => !catalog.has(key)).map((key) => `${key} (${used.get(key)?.[0]})`)).toEqual([])
  })

  it('has no key the code does not use', () => {
    expect([...catalog].filter((key) => !used.has(key) && !isChartKey(key) && !RETIRED_KEYS.has(key))).toEqual([])
  })

  it('has no chart key that the frontend code also uses (a chart key is only ever named by a chart)', () => {
    expect([...catalog].filter((key) => isChartKey(key) && used.has(key))).toEqual([])
  })

  it('has an Italian entry for every chart key, and each chart prefix still names a key', () => {
    expect([...catalog].filter((key) => isChartKey(key) && !(key in it_))).toEqual([])
    for (const prefix of CHART_KEY_PREFIXES) {
      expect([...catalog].some((key) => key.startsWith(prefix)), prefix).toBe(true)
    }
  })

  it('names every key app.<area>.<component>.<purpose>, lowercase, dot-separated, kebab inside a segment', () => {
    expect([...catalog].filter((key) => !CRD_HELP_KEY.test(key) && !BREAKGLASS_PHASE_KEY.test(key) && !/^app\.[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*){2,}$/.test(key))).toEqual([])
  })

  it('names a CRD help text app.marketplace.install.crd.<Kind>.<field path>, the field names as the CRD spells them', () => {
    // The install form looks a field's help text up by the CRD's own names (camelCase, as in the schema), so these keys cannot be kebab-case.
    const crdKeys = [...catalog].filter((key) => key.startsWith('app.marketplace.install.crd.'))
    expect(crdKeys.filter((key) => !CRD_HELP_KEY.test(key))).toEqual([])
    expect(CRD_HELP_KEY.test('app.marketplace.install.crd.CompositionDefinition.spec.apiRef.name')).toBe(true)
    expect(CRD_HELP_KEY.test('app.marketplace.install.crd.compositionDefinition.spec')).toBe(false)
    expect(CRD_HELP_KEY.test('app.marketplace.install.crd.CompositionDefinition.spec.api-ref')).toBe(false)
  })

  it('has no key in the Italian catalog that English lacks (the translations are a later step, and may be empty)', () => {
    expect(Object.keys(it_).filter((key) => !catalog.has(key))).toEqual([])
  })
})
