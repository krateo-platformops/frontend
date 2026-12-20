/**
 * Collapse draws the cards of a group with the Listy row renderer, so its `itemTemplate` schema is Listy's.
 * The copy in Collapse.schema.json is derived from Listy.schema.json here, never edited by hand:
 *   npx tsx scripts/sync-collapse-item-template.ts          rewrite the copy
 *   npx tsx scripts/sync-collapse-item-template.ts --check  fail when it is out of step
 * Run it after a change to Listy's `itemTemplate`, then the usual regeneration for Collapse (types, CRD, readme).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const UI = join(dirname(fileURLToPath(import.meta.url)), '..')
const LISTY = join(UI, 'src/widgets/List/Listy.schema.json')
const COLLAPSE = join(UI, 'src/widgets/Collapse/Collapse.schema.json')

type Schema = { properties: { spec: { properties: { widgetData: { properties: { itemTemplate: unknown } } } } } }
const itemTemplateOf = (schema: Schema) => schema.properties.spec.properties.widgetData.properties

export const collapseCopyIsCurrent = (): boolean => {
  const listy = JSON.parse(readFileSync(LISTY, 'utf8')) as Schema
  const collapse = JSON.parse(readFileSync(COLLAPSE, 'utf8')) as Schema
  return JSON.stringify(itemTemplateOf(listy).itemTemplate) === JSON.stringify(itemTemplateOf(collapse).itemTemplate)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes('--check')
  if (collapseCopyIsCurrent()) {
    console.warn('Collapse itemTemplate schema matches Listy')
  } else if (check) {
    console.error('Collapse.schema.json itemTemplate differs from Listy.schema.json: run `npx tsx scripts/sync-collapse-item-template.ts`')
    process.exit(1)
  } else {
    const listy = JSON.parse(readFileSync(LISTY, 'utf8')) as Schema
    const text = readFileSync(COLLAPSE, 'utf8')
    const collapse = JSON.parse(text) as Schema
    itemTemplateOf(collapse).itemTemplate = itemTemplateOf(listy).itemTemplate
    writeFileSync(COLLAPSE, `${JSON.stringify(collapse, null, 2)}${text.endsWith('\n') ? '\n' : ''}`)
    console.warn('Collapse itemTemplate schema rewritten from Listy')
  }
}
