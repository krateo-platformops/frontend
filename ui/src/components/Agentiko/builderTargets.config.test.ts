/**
 * THE BUILDER DEFAULTS AN INSTALL ACTUALLY GETS — the chart's values.schema.json, not values.yaml.
 *
 * The installer builds a component's values from its schema's DEFAULTS, so a key that is only in
 * values.yaml never reaches the cluster, and a default fixed only there is silently overridden by
 * the schema's old one. That is the drift `values-schema-drift.yaml` gates in CI for the whole
 * `config` block; this pins the builder keys the frontend reads, from the same files, so a key added
 * to ConfigContext and builderTargets but never regenerated into the schema fails here, next to the
 * code that reads it, rather than as an install whose publishes are never seeded.
 *
 * On the demo cluster the installer overrides none of these but AUTOPILOT_PAGE_BUILDER_REPO, so these
 * defaults are what the next frontend pin bump deploys.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

import { builderTemplateUrl, resolveBuilderTarget, type BuilderTargetKey } from './builderTargets'

const CHART = join(__dirname, '..', '..', '..', '..', 'helm', 'frontend')

interface ConfigSchema { properties: { config: { default?: Record<string, unknown>; properties: Record<string, { default?: unknown }> } } }

const schema = JSON.parse(readFileSync(join(CHART, 'values.schema.json'), 'utf8')) as ConfigSchema
const valuesText = readFileSync(join(CHART, 'values.yaml'), 'utf8')
const values = load(valuesText) as { config: Record<string, unknown> }

/** The comment lines directly above `key:` in values.yaml, joined — what an operator reads for it. */
const commentAbove = (key: string): string => {
  const lines = valuesText.split('\n')
  const at = lines.findIndex((line) => line.trimStart().startsWith(`${key}:`))
  const block: string[] = []
  for (let i = at - 1; i >= 0 && lines[i].trimStart().startsWith('#'); i -= 1) {
    block.unshift(lines[i].trimStart().replace(/^#\s?/, '').trim())
  }
  return block.join(' ')
}

/**
 * Every key builderTargets reads, under the name values.yaml defaults it by (the AUTOPILOT_ one),
 * mapped to the AGENTIKO_ name that also reaches it. Typed against BuilderTargetKey, so a key added
 * there and not here fails to compile.
 */
const BUILDER_KEYS: Record<BuilderTargetKey, readonly [deprecated: string, current: string]> = {
  BLUEPRINT_BUILDER_REPO: ['AUTOPILOT_BLUEPRINT_BUILDER_REPO', 'AGENTIKO_BLUEPRINT_BUILDER_REPO'],
  BLUEPRINT_BUILDER_TEMPLATE: ['AUTOPILOT_BLUEPRINT_BUILDER_TEMPLATE', 'AGENTIKO_BLUEPRINT_BUILDER_TEMPLATE'],
  KOG_BUILDER_REPO: ['AUTOPILOT_KOG_BUILDER_REPO', 'AGENTIKO_KOG_BUILDER_REPO'],
  KOG_BUILDER_TEMPLATE: ['AUTOPILOT_KOG_BUILDER_TEMPLATE', 'AGENTIKO_KOG_BUILDER_TEMPLATE'],
  PAGE_BUILDER_REPO: ['AUTOPILOT_PAGE_BUILDER_REPO', 'AGENTIKO_PAGE_BUILDER_REPO'],
  PAGE_BUILDER_TEMPLATE: ['AUTOPILOT_PAGE_BUILDER_TEMPLATE', 'AGENTIKO_PAGE_BUILDER_TEMPLATE'],
}
const DEFAULTED_NAMES = Object.values(BUILDER_KEYS).map(([deprecated]) => deprecated)
const CURRENT_NAMES = Object.values(BUILDER_KEYS).map(([, current]) => current)

/**
 * What the installer deploys for a key: its own per-key default. The `config` object carries no
 * default of its own (scripts/gen-config-schema.py): an object default would have to omit the
 * default-less keys while values.yaml carries them, and the installer would freeze it into the spec.
 */
const deployed = (key: string): unknown => schema.properties.config.properties[key]?.default

/**
 * Keys added once core-provider was known to copy schema defaults into the composition spec, where a
 * default freezes the value over values.yaml (scripts/gen-config-schema.py NO_DEFAULT). Typed, never
 * defaulted: an absent key falls through to values.yaml at helm render.
 */
const UNDEFAULTED = new Set(['AUTOPILOT_KOG_BUILDER_TEMPLATE'])

describe('the builder keys the frontend reads have schema defaults, in step with values.yaml', () => {
  it('the config object has NO default of its own, so no key can be frozen through it', () => {
    expect(schema.properties.config).not.toHaveProperty('default')
  })

  it.each([...UNDEFAULTED])('%s is declared and typed, carries NO default, and values.yaml sets it', (key) => {
    const property = schema.properties.config.properties[key] as { default?: unknown; type?: string } | undefined
    expect(property, `${key} is not in values.schema.json — run python3 scripts/gen-config-schema.py`).toBeDefined()
    expect(property?.type).toBe('string')
    expect(property).not.toHaveProperty('default')
    expect(schema.properties.config.default ?? {}).not.toHaveProperty(key)
    expect(values.config[key]).toBe('krateo-blueprints/builder-scaffold')
  })

  it.each(DEFAULTED_NAMES.filter((key) => !UNDEFAULTED.has(key)))('%s is declared, defaulted and agrees with values.yaml', (key) => {
    const property = schema.properties.config.properties[key]
    expect(property, `${key} is not in values.schema.json — run python3 scripts/gen-config-schema.py`).toBeDefined()
    expect(property.default).toBe(values.config[key])
  })
})

describe('the AGENTIKO_ names of the builder keys are accepted, and never defaulted', () => {
  // A default would be copied into the composition spec, and would then beat every installer override
  // still written under the AUTOPILOT_ name — which is every installer today.
  it.each(CURRENT_NAMES)('%s is declared and typed, carries NO default, and values.yaml does not set it', (key) => {
    const property = schema.properties.config.properties[key] as { default?: unknown; type?: string } | undefined
    expect(property, `${key} is not in values.schema.json — run python3 scripts/gen-config-schema.py`).toBeDefined()
    expect(property?.type).toBe('string')
    expect(property).not.toHaveProperty('default')
    expect(schema.properties.config.default ?? {}).not.toHaveProperty(key)
    expect(values.config).not.toHaveProperty(key)
  })
})

describe('the defaults themselves (D1, D8)', () => {
  it('seeds BOTH builders from the one chart-free scaffold', () => {
    // The old page template carried an example chart and its own CompositionDefinition, and the
    // copy took both: git-provider's .krateoignore stops rendering, not copying.
    expect(deployed('AUTOPILOT_PAGE_BUILDER_TEMPLATE')).toBe('krateo-blueprints/builder-scaffold')
    expect(deployed('AUTOPILOT_BLUEPRINT_BUILDER_TEMPLATE')).toBe('krateo-blueprints/builder-scaffold')
  })

  it('gives the blueprint builder an OWNER, and a repo segment that names no repository', () => {
    // Empty, it left the builder's "Registered as" row blank and every publish asking for an org.
    // The repo segment is a fallback nothing publishes to — the chart's own name is always the
    // repository — so it must not be a name GitHub would accept: the publish CREATES a missing repo.
    const target = resolveBuilderTarget(deployed('AUTOPILOT_BLUEPRINT_BUILDER_REPO') as string)
    expect(target.owner).toBe('krateo-blueprints')
    expect(target.repo).not.toMatch(/^[A-Za-z0-9._-]+$/)
  })
})

describe('what values.yaml tells a self-hosted SCM install about the templates', () => {
  // The default template is a github.com repository, and it is cloned from AUTOPILOT_GIT_HOST. On
  // any other host that repository does not exist, the seed clone fails, and every publish waits on
  // it forever without appearing in any list — while an unseeded publish worked there before the
  // templates had defaults. The operator reads values.yaml, so values.yaml has to say it.
  it('the templates are cloned from AUTOPILOT_GIT_HOST, not github.com', () => {
    const template = resolveBuilderTarget(deployed('AUTOPILOT_BLUEPRINT_BUILDER_TEMPLATE') as string)
    expect(builderTemplateUrl(template, 'gitlab.example.com')).toBe('https://gitlab.example.com/krateo-blueprints/builder-scaffold.git')
  })

  it('says so above the template keys, with both ways out', () => {
    const doc = commentAbove('AUTOPILOT_PAGE_BUILDER_TEMPLATE')
    expect(doc).toMatch(/cloned from AUTOPILOT_GIT_HOST, not from github\.com/)
    expect(doc).toMatch(/mirror krateo-blueprints\/builder-scaffold at the same owner\/repo on that host/)
    expect(doc).toMatch(/set BOTH AUTOPILOT_PAGE_BUILDER_TEMPLATE and AUTOPILOT_BLUEPRINT_BUILDER_TEMPLATE to ""/)
  })

  it('and again above the SCM/host keys, where the change is made', () => {
    // The pair shares one comment, above AUTOPILOT_GIT_SCM.
    expect(commentAbove('AUTOPILOT_GIT_SCM')).toMatch(/Changing the host also moves where the builder templates above are cloned from/)
  })
})
