/* eslint-disable no-console */
/**
 * THE FIRST LOAD HAS A SIZE LIMIT, and a build that makes it bigger fails.
 *
 * WHAT THE FIRST LOAD IS: the files a page cannot start without: the scripts and styles named in dist/index.html and, from each script, the
 * files it imports STATICALLY (a `import(...)` is loaded later and does not count). Their size is what each costs on the wire: gzip -9, as
 * scripts/compress-static.sh makes them for nginx. The first load before this limit was 2.87 MB compressed, and 2.11 MB once the icons and the Italian catalog were files of their own;
 * every extra megabyte is seconds for somebody on a slow line.
 *
 * WHY IT FAILS: a first load grows one innocent import at a time (an icon pack, a language, a library used by one page), and nobody sees it
 * until the page is slow. So the figure is checked at every build, against `first-load-budget.json`: the size recorded when the first load
 * was last made smaller, plus 5 %.
 *
 * WHEN IT FAILS: either the growth is not worth it (move the code behind a route or a lazy `import()`), or it is: record the new figure with
 * `npm run first-load-size -- --write` and say why in the commit. The message names the files that grew.
 *
 *   tsx scripts/first-load-size.ts [dist]            checks (exit 1 over the limit)
 *   tsx scripts/first-load-size.ts [dist] --write    records the budget from this build (+5 %)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'

export interface Budget {
  /** The limit for the whole first load, gzipped bytes: the recorded total plus MARGIN. */
  limitGzipBytes: number
  /** What each file weighed when the budget was recorded, gzipped bytes, by name without its hash. */
  files: Record<string, number>
  recordedOn?: string
}

export const MARGIN = 0.05

/** `index-B1x9_aQz.js` -> `index.js`: the file's name without its content hash, so a file is recognised from one build to the next. */
export const stableName = (file: string): string => file.replace(/-[A-Za-z0-9_-]{8}(\.[a-z.]+)$/, '$1')

const ASSET_REF = /(?:src|href)="\/?assets\/([^"]+\.(?:js|css))"/g
const STATIC_IMPORT = /(?:^|[;}\n ])(?:import|export)\s*(?:[^"'();]*?\bfrom\s*)?["']\.\/([^"']+\.js)["']/g

/** The files of the first load: those index.html names and, recursively, what their code imports statically. */
export const firstLoadFiles = (dist: string): string[] => {
  const html = readFileSync(join(dist, 'index.html'), 'utf8')
  const seen = new Set<string>()
  const pending = [...html.matchAll(ASSET_REF)].map((match) => match[1])
  while (pending.length > 0) {
    const file = pending.pop()!
    if (seen.has(file) || !existsSync(join(dist, 'assets', file))) { continue }
    seen.add(file)
    if (file.endsWith('.js')) {
      for (const match of readFileSync(join(dist, 'assets', file), 'utf8').matchAll(STATIC_IMPORT)) { pending.push(match[1]) }
    }
  }

  return [...seen].sort()
}

export const measure = (dist: string): { files: Record<string, number>; total: number } => {
  const files: Record<string, number> = {}
  for (const file of firstLoadFiles(dist)) {
    const size = gzipSync(readFileSync(join(dist, 'assets', file)), { level: 9 }).length
    files[stableName(file)] = (files[stableName(file)] ?? 0) + size
  }

  return { files, total: Object.values(files).reduce((sum, size) => sum + size, 0) }
}

const megabytes = (bytes: number): string => `${(bytes / 1_000_000).toFixed(2)} MB`

/** The failure message, or undefined when the first load is within the limit. Names the files that grew or that are new. */
export const verdict = (now: { files: Record<string, number>; total: number }, budget: Budget): string | undefined => {
  if (now.total <= budget.limitGzipBytes) { return undefined }
  const grown = Object.entries(now.files)
    .map(([name, size]) => ({ name, size, was: budget.files[name] }))
    .filter(({ size, was }) => was === undefined || size > was)
    .sort((left, right) => (right.size - (right.was ?? 0)) - (left.size - (left.was ?? 0)))
    .map(({ name, size, was }) => `  ${name}: ${was === undefined ? 'new, ' : `${megabytes(was)} -> `}${megabytes(size)}`)

  return [
    `The first load is now ${megabytes(now.total)} compressed; the limit is ${megabytes(budget.limitGzipBytes)} (ui/first-load-budget.json).`,
    'Every file below is loaded before a page can draw anything, on every visit to a new version. Files that grew or are new:',
    ...grown,
    'Move the code behind a route or a lazy import(). If the growth is worth it, record the new figure with `npm run first-load-size -- --write` and say why in the commit.',
  ].join('\n')
}

export const budgetFrom = (now: { files: Record<string, number>; total: number }, recordedOn: string): Budget => ({
  files: now.files,
  limitGzipBytes: Math.ceil(now.total * (1 + MARGIN)),
  recordedOn,
})

const main = () => {
  const dist = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'dist'
  const budgetPath = join(dirname(import.meta.dirname), 'first-load-budget.json')
  const now = measure(dist)
  if (process.argv.includes('--write')) {
    writeFileSync(budgetPath, `${JSON.stringify(budgetFrom(now, new Date().toISOString().slice(0, 10)), null, 2)}\n`)
    console.log(`recorded: ${megabytes(now.total)} compressed, limit ${megabytes(Math.ceil(now.total * (1 + MARGIN)))}`)

    return
  }
  const budget = JSON.parse(readFileSync(budgetPath, 'utf8')) as Budget
  const message = verdict(now, budget)
  if (message) {
    console.error(message)
    process.exit(1)
  }
  console.log(`first load ${megabytes(now.total)} compressed, within the limit of ${megabytes(budget.limitGzipBytes)}`)
}

if (process.argv[1] && import.meta.filename === process.argv[1]) { main() }
