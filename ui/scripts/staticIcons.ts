/**
 * WHICH FONT AWESOME ICONS GO INTO THE PROGRAM, and which wait for the first one that is asked for.
 *
 * All 2163 icons of the three free packs used to be registered at start-up (1.6 MB of the first page's program, measured). The program
 * now carries only the icons that its own code and the charts name; every other name is loaded, all at once, from one file the first time
 * a page asks for a name that is not among them (src/icons/FontAwesomeIcon.tsx). A name that is in no pack is as it always was: nothing is drawn.
 *
 * WHAT IS SCANNED, as text (no code is run): the program's own sources (tests and generated files left out), this repository's charts and
 * examples and docs, plus `scripts/static-icons.charts.txt`, which lists the names that the charts of other repositories use. A name is `fa-<name>` anywhere, or a quoted name after `'fas' | 'far' | 'fab'` in an array. A scanned
 * name that is no icon of any pack is ignored. A name that is built at run time and appears nowhere as text is not found here: it takes the
 * file loaded on demand, which is the safe side.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import * as brands from '@fortawesome/free-brands-svg-icons'
import * as regular from '@fortawesome/free-regular-svg-icons'
import * as solid from '@fortawesome/free-solid-svg-icons'

export const PACKS = [
  { icons: solid as unknown as Record<string, unknown>, module: '@fortawesome/free-solid-svg-icons', name: 'solid' },
  { icons: regular as unknown as Record<string, unknown>, module: '@fortawesome/free-regular-svg-icons', name: 'regular' },
  { icons: brands as unknown as Record<string, unknown>, module: '@fortawesome/free-brands-svg-icons', name: 'brands' },
] as const

interface Definition { icon: [number, number, (string | number)[], string, string]; iconName: string }
const isDefinition = (value: unknown): value is Definition =>
  typeof value === 'object' && value !== null && 'iconName' in value && Array.isArray((value as { icon?: unknown }).icon)

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'coverage'])
const SOURCE_EXT = /\.(tsx?|ya?ml|json|md|tpl|jsonnet)$/
const NOT_SCANNED = /(\.test\.|\.generated\.|\.d\.ts$|\.snap$)/

const walk = (dir: string): string[] => {
  const out: string[] = []
  let entries: string[] = []
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry)) { continue }
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      out.push(...walk(full))
    } else if (SOURCE_EXT.test(entry) && !NOT_SCANNED.test(entry)) {
      out.push(full)
    }
  }
  return out
}

const FA_NAME = /(?<![A-Za-z0-9_-])fa-([a-z0-9]+(?:-[a-z0-9]+)*)/g
const PAIR = /'fa[srb]'\s*,([^\]]*)\]/g
const QUOTED = /'([a-z0-9]+(?:-[a-z0-9]+)*)'/g

/** Every icon name the text mentions, as written (an alias stays an alias). */
export const namesIn = (text: string): Set<string> => {
  const names = new Set<string>()
  for (const match of text.matchAll(FA_NAME)) { names.add(match[1]) }
  for (const pair of text.matchAll(PAIR)) {
    for (const quoted of pair[1].matchAll(QUOTED)) { names.add(quoted[1]) }
  }
  return names
}

export const scanNames = (roots: string[]): string[] => {
  const names = new Set<string>()
  for (const root of roots) {
    for (const file of walk(root)) {
      for (const name of namesIn(readFileSync(file, 'utf8'))) { names.add(name) }
    }
  }
  return [...names].sort()
}

/** The exports (per pack) that answer to a name: its own, or the icon that lists it as an alias. */
export const exportsFor = (names: string[]): { exportName: string; local: string; module: string }[] => {
  const chosen = new Map<string, { exportName: string; local: string; module: string }>()
  for (const pack of PACKS) {
    for (const [exportName, value] of Object.entries(pack.icons)) {
      if (!isDefinition(value)) { continue }
      const aliases = value.icon[2].filter((alias): alias is string => typeof alias === 'string')
      if (names.includes(value.iconName) || aliases.some((alias) => names.includes(alias))) {
        // An alias export (faCog, faGear) is the same object under two names: one import is enough.
        const key = `${pack.module}#${value.iconName}`
        const camel = `fa${value.iconName.replace(/(^|-)([a-z0-9])/g, (_, __, char: string) => char.toUpperCase())}`
        if (!chosen.has(key) || exportName === camel) { chosen.set(key, { exportName, local: `${pack.name}${exportName.slice(2)}`, module: pack.module }) }
      }
    }
  }
  return [...chosen.values()].sort((left, right) => (left.module + left.exportName).localeCompare(right.module + right.exportName))
}

export const renderModule = (names: string[], fromChartsFile: number): string => {
  const chosen = exportsFor(names)
  // ONE FILE PER ICON, not the pack's index: the index is also what the file loaded on demand (allIcons.ts) imports, and a module that both
  // the first page and the on-demand file import becomes ONE shared file that the first page loads whole (measured: 1.7 MB). Each icon file
  // is its own module, so the first page carries these icons and nothing else. The three packs share some export names (faBell is in the
  // solid and the regular one): each import is renamed after its pack.
  const imports = chosen.map(({ exportName, local, module }) => `import { definition as ${local} } from '${module}/${exportName}'`).join('\n')
  const exportNames = chosen.map(({ local }) => local)
  return `// GENERATED by ui/scripts/gen-static-icons.ts. Do not edit: run \`npm run gen-static-icons\`; CI fails when this file is stale.
// The icons the program carries (${chosen.length}, from ${names.length} scanned names). Every other icon is loaded on demand (src/icons/allIcons.ts).
// Names read from scripts/static-icons.charts.txt (other repositories' charts): ${fromChartsFile}
${imports}

export const STATIC_ICONS = [${exportNames.join(', ')}]
`
}
