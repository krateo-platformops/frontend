/**
 * Guards the two minimatch entries in ui/package.json "overrides" so they cannot go stale silently.
 *
 *   "eslint-plugin-json-schema-validator": { "minimatch": "^11.0.8" }
 *       GHSA-c859-jr93-m5j4 and GHSA-g3hv-75wg-m249 affect every minimatch 10.x, and the plugin's
 *       latest release still declares ^10.0.0.
 *   "eslint": { "minimatch": "^3.1.5" }
 *       npm 11's arborist keeps override sets per node and applies the scoped override above to
 *       eslint's own minimatch edges through the shared hoisted node, which re-resolves minimatch to
 *       the newest 11.x and makes `npm ci` reject the lockfile whenever a new 11.x is published
 *       (placeDep ROOT minimatch REPLACE ... want ^11.0.8; see "updateOverridesEdgeInAdded" in
 *       @npmcli/arborist lib/node.js). The counter-override restates eslint's declared range.
 *
 * An override replaces a declared range silently, so each entry is checked against the installed
 * package it compensates for.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { gte, minVersion } from 'semver'
import { describe, expect, it } from 'vitest'

const UI = join(__dirname, '..')

interface PackageJson {
  dependencies?: Record<string, string>
  overrides?: Record<string, string | Record<string, string>>
}

const readJson = (path: string): PackageJson => JSON.parse(readFileSync(path, 'utf8')) as PackageJson

const own = readJson(join(UI, 'package.json'))
const installed = (name: string): PackageJson => readJson(join(UI, 'node_modules', name, 'package.json'))

const PLUGIN = 'eslint-plugin-json-schema-validator'
const FIXED = '11.0.8'

describe('minimatch overrides in ui/package.json', () => {
  it('the eslint counter-override still equals the range eslint declares', () => {
    const declared = installed('eslint').dependencies?.minimatch
    const override = (own.overrides?.eslint as Record<string, string> | undefined)?.minimatch
    const message = [
      `eslint changed its minimatch range (declares "${declared}", override pins "${String(override)}").`,
      'Update or remove the "eslint" minimatch counter-override in ui/package.json;',
      `it exists only because npm 11 arborist leaks the scoped override of ${PLUGIN} into eslint's edges`,
      '(@npmcli/arborist lib/node.js updateOverridesEdgeInAdded).',
    ].join(' ')
    expect(override, message).toBe(declared)
  })

  it(`${PLUGIN} still needs its scoped minimatch override`, () => {
    const declared = installed(PLUGIN).dependencies?.minimatch ?? ''
    const min = minVersion(declared)?.version ?? '0.0.0'
    const message = [
      `${PLUGIN} now declares minimatch "${declared}", which no longer allows anything below ${FIXED}.`,
      `Drop both the scoped "${PLUGIN}" override and the "eslint" minimatch counter-override from ui/package.json,`,
      'then re-run npm install --package-lock-only with npm 11 and check the lock diff is empty',
      '(GHSA-c859-jr93-m5j4, GHSA-g3hv-75wg-m249).',
    ].join(' ')
    expect(gte(min, FIXED), message).toBe(false)
  })
})
