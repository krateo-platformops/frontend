// p-picker2.mjs (R22 round 2: no double heading, Platform set apart under a line, note under the heading, no figure beside Everything, search from 12, phone via the drawer, "Platform and 2 tenants") UI OUT LABEL PORT : DRAWING ONLY for the namespace picker, decided R22 (a namespace is a tenant; ONE word; the platform's own namespaces are ONE entry).
//   Top entry: "Everything" (people who may also see the platform's namespaces) | "All tenants" (everyone else). Heading "Tenants" (each one is a namespace), each tenant by
//   its display name with the namespace small beside it; a line; ONE entry "Platform" standing for all the platform's own namespaces (those without the tenant label),
//   only for people who may read at least one. No technical names. The word is "Tenants" whatever tenancy.word says, because it lists namespaces.
// Nothing is built: today's REAL Select widget (the shell's namespace switcher, multi, queryParam projects) is given the options the RESTAction would return.
// Limits of the real widget, shown as it draws them: the group heading has no note line (the note rides in the panel footer); the closed text for several picked is one
// `summary` template ("{count} tenants"), so "Platform and 2 tenants" reads "3 tenants" today: the build needs a summary that names Platform.
// Every picture has a POSITIVE check (expected words on the page; for a tenant's user "Platform" must NOT be offered; no error notice).
import { baseFixtures, open, playwright, startVite, widget, USER_LOCALE, italianHandler } from './harness.mjs'
const UI = process.argv[2]; const OUT = process.argv[3]; const LABEL = process.argv[4] ?? 'picker'; const PORT = Number(process.argv[5] ?? 5219)
const vite = await startVite(UI, PORT); const pw = await playwright(UI)
process.on('uncaughtException', (e) => { console.log('CRASH', String(e).slice(0, 500)); vite.kill(); process.exit(2) })

const X = {
  en: { everything: 'Everything', allTenants: 'All tenants', label: 'Tenants', heading: 'Tenants', platform: 'Platform', platformHint: 'The platform\u2019s own namespaces', note: 'Each tenant is a namespace.', summary: '{count} tenants', summaryWith: '{standalone} and {rest}', search: 'Search {count} tenants' },
  it: { everything: 'Tutto', allTenants: 'Tutti i tenant', label: 'Tenant', heading: 'Tenant', platform: 'Piattaforma', platformHint: 'I namespace della piattaforma', note: 'Ogni tenant è un namespace.', summary: '{count} tenant', summaryWith: '{standalone} e {rest}', search: 'Cerca tra {count} tenant' },
}
// A tenant with a display name shows it with the namespace small beside it; one without (no label) shows its namespace name alone. The platform's own namespaces (kube-*, krateo-*) are not listed: one entry stands for them.
const TENANTS = [['Acme', 'tenant-acme'], ['Globex', 'tenant-globex'], ['Initech', 'tenant-initech'], ['orders', 'orders'], ['payments-team', 'payments-team'], ['Wayne', 'tenant-wayne']]
const MANY = Array.from({ length: 30 }, (_, i) => (i % 5 === 4 ? [`team-${i}`, `team-${i}`] : [['Acme', 'Atlas', 'Borealis', 'Cobalt', 'Delta', 'Ember'][i % 6] + (i < 6 ? '' : ` ${Math.floor(i / 6) + 1}`), `tenant-${i}`]))

const fixtures = (lang, who, many) => {
  const x = X[lang]; const f = baseFixtures(); const list = many ? MANY : TENANTS
  const admin = who === 'admin'
  f['ns-select'] = widget('Select', 'ns-select', {
    allowClear: true, label: x.label, mode: 'multiple', name: 'projects', panelHeading: false, searchFrom: 12, searchPlaceholder: x.search, summaryWith: x.summaryWith, placeholder: admin ? x.everything : x.allTenants, queryParam: 'projects', size: 'small', summary: x.summary,
    options: [...list.map(([label, value], i) => ({ group: x.heading, ...(i === 0 ? { groupNote: x.note } : {}), ...(label === value ? {} : { hint: value }), label, value })), ...(admin ? [{ hint: x.platformHint, label: x.platform, setApart: true, standalone: true, value: '~platform' }] : [])],
  })
  return f
}
const clickOpen = async (page) => { await page.locator('.ant-select').first().click(); await page.waitForTimeout(800) }
const search = (text) => async (page) => { await clickOpen(page); const box = page.locator('.ant-select-dropdown input.ant-input').first(); await box.fill(text); await page.waitForTimeout(700) }
const viaDrawer = async (page) => { await page.locator('button[aria-label*=enu], .anticon-menu').first().click(); await page.waitForTimeout(800); await clickOpen(page) }
const tick = (name) => async (page) => { await clickOpen(page); await page.locator('.ant-select-dropdown').getByText(name, { exact: true }).first().click(); await page.waitForTimeout(600) }
// [file, who, lang, width, afterLoad, url query, expected words, forbidden words, clip to header?]
const PICS = [
  ['1-admin-open-en-1240', 'admin', 'en', 1240, clickOpen, '', [/Everything/i, /Tenants/i, /Acme/, /Platform/, /Each tenant is a namespace/i, /platform\u2019s own namespaces/i], [], 1],
  ['2-tenant-user-open-en-1240', 'tenant', 'en', 1240, clickOpen, '', [/All tenants/i, /Tenants/i, /Acme/, /Each tenant is a namespace/i], [/Platform/], 1],
  ['3-admin-open-it-1240', 'admin', 'it', 1240, clickOpen, '', [/Tutto/i, /Tenant/i, /Piattaforma/i, /Ogni tenant è un namespace/i, /I namespace della piattaforma/i], [/Platform\b/], 1],
  ['4-tenant-user-open-it-1240', 'tenant', 'it', 1240, clickOpen, '', [/Tutti i tenant/i, /Acme/], [/Piattaforma/i], 1],
  ['5-admin-phone-drawer-open-en-390', 'admin', 'en', 390, viaDrawer, '', [/Everything/i, /Platform/], [], 1],
  ['6a-long-list-open-en-1240', 'admin', 'en', 1240, clickOpen, '', [/Search 30 tenants/i, /Everything/i], [], 1],
  ['6b-long-list-typed-ac-en-1240', 'admin', 'en', 1240, search('ac'), '', [/Acme/, /Search 30 tenants|ac/i], [/Borealis/], 1],
  ['7-platform-ticked-open-en-1240', 'admin', 'en', 1240, tick('Platform'), '', [/Platform/], [], 1],
  ['8-closed-everything-en', 'admin', 'en', 1240, null, '', [/Everything/i], [], 0],
  ['9-closed-all-tenants-en', 'tenant', 'en', 1240, null, '', [/All tenants/i], [], 0],
  ['10-closed-one-tenant-en', 'admin', 'en', 1240, null, '?projects=tenant-acme', [/Acme/], [], 0],
  ['11-closed-three-tenants-en', 'admin', 'en', 1240, null, '?projects=tenant-acme,tenant-globex,tenant-wayne', [/3 tenants/], [], 0],
  ['12-closed-platform-en', 'admin', 'en', 1240, null, '?projects=~platform', [/Platform/], [], 0],
  ['13-closed-platform-and-two-en', 'admin', 'en', 1240, null, '?projects=~platform,tenant-acme,tenant-globex', [/Platform and 2 tenants/], [], 0],
  ['14-closed-platform-and-one-en', 'admin', 'en', 1240, null, '?projects=~platform,tenant-acme', [/Platform and Acme/], [], 0],
]
try {
  for (const [file, who, lang, vp, after, q, want, forbid, open1] of PICS) {
    const it = lang === 'it'
    const o = await open({ colorScheme: 'light', extraConfig: it ? { USER_LOCALE } : {}, fixtures: fixtures(lang, who, /long/.test(file)), handler: it ? italianHandler : undefined, locale: lang, outDir: OUT, port: PORT, pw, signedIn: true, viewport: { width: vp, height: /closed/.test(file) ? 200 : 900 } })
    await o.page.goto(`http://127.0.0.1:${PORT}/compositions${q}`)
    await o.page.locator('.ant-select').first().waitFor({ timeout: 90000 }).catch((e) => console.log('STEP-FAILED wait', file, String(e).slice(0, 160)))
    await o.page.waitForTimeout(1500)
    if (after) { await after(o.page).catch((e) => console.log('STEP-FAILED', file, String(e).slice(0, 200))) }
    const text = await o.page.evaluate(() => document.body.innerText)
    const errors = await o.page.locator('.ant-notification-notice-error, .ant-message-error, .ant-alert-error').count()
    // An open panel names the list ONCE: the heading \"Tenants\" appears one time in the panel (not above the top entry as well). Case-insensitive: the heading is drawn in capitals.
    const headings = open1 ? await o.page.evaluate(() => (document.querySelector('.ant-select-dropdown')?.innerText.match(/^(tenants|tenant)$/gim) ?? []).length) : 1
    if (headings !== 1) { console.log('HEADING-COUNT', file, headings) }
    const missing = want.filter((re) => !re.test(text)).map(String); const present = forbid.filter((re) => re.test(text)).map(String)
    await o.page.screenshot({ fullPage: false, path: `${OUT}/${LABEL}-${file}.png` })
    console.log(`POSITIVE ${missing.length === 0 && present.length === 0 && errors === 0 && headings === 1 ? 'PASS' : 'FAIL'} ${file} missing=${JSON.stringify(missing)} forbidden-present=${JSON.stringify(present)} error-notices=${errors}`)
    await o.browser.close()
  }
} finally { vite.kill() }
