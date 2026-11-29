/* eslint-disable no-console */
/**
 * Write the `<field>Key` sibling beside every `x-krateo-translatable` field of every widget schema
 * (and of the shared actions fragment the widgets copy). See scripts/i18n-schema.ts for the rule and
 * for why the sibling lives in the schema file.
 *
 * `--check` writes nothing and fails, naming each field, when a sibling is missing or is not the one
 * this would write, or when a real field is shadowed by the `*Key` convention. CI runs it, so a field
 * marked translatable without regenerating the schema fails the pull request.
 *
 * Regeneration chain after a change: this, then `generate-types`, `generate-crds` (copy into
 * helm/frontend-crds/templates), `gen-widget-kinds`.
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { glob } from 'glob'

import { renderFieldNamesModule, shadowedFields, syncTranslationKeys, translatableFields } from './i18n-schema'

const uiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const NAMES_MODULE = path.join(uiDir, 'src/i18n/translatableFields.generated.ts')

const run = async () => {
  const check = process.argv.includes('--check')
  const files = [
    ...(await glob('src/widgets/**/*.schema.json', { absolute: true, cwd: uiDir })),
    path.join(uiDir, 'src/schemas/actions.schema.json'),
  ].sort()

  let failed = false
  let added = 0
  const names = new Set<string>()
  for (const file of files) {
    const shown = path.relative(uiDir, file)
    // eslint-disable-next-line no-await-in-loop
    const text = await fs.readFile(file, 'utf8')
    const result = syncTranslationKeys(text)
    for (const field of translatableFields(result.text)) { names.add(field.slice(field.lastIndexOf('.') + 1)) }
    for (const problem of [...result.problems, ...shadowedFields(text).map((field) => `${field}: a \`*Key\` field beside a field that is not translatable would be read as a message key`)]) {
      console.error(`::error file=ui/${shown}::${problem}`)
      failed = true
    }
    if (result.added.length === 0) { continue }
    added += result.added.length
    if (check) {
      for (const field of result.added) { console.error(`::error file=ui/${shown}::missing the generated key sibling of ${field}`) }
      failed = true
    } else {
      // eslint-disable-next-line no-await-in-loop
      await fs.writeFile(file, result.text)
      console.log(`${shown}: added ${result.added.length}`)
    }
  }

  // The names, as the resolver reads them (src/i18n/resolveKeys.ts). Generated from the same marks, so
  // the runtime rule and the schemas cannot disagree about what a message key can be a sibling of.
  const module = renderFieldNamesModule([...names])
  const current = await fs.readFile(NAMES_MODULE, 'utf8').catch(() => null)
  if (current !== module) {
    if (check) {
      console.error(`::error file=ui/${path.relative(uiDir, NAMES_MODULE)}::differs from the translatable field names the schemas mark`)
      failed = true
    } else {
      await fs.writeFile(NAMES_MODULE, module)
      console.log(`${path.relative(uiDir, NAMES_MODULE)}: ${names.size} field names`)
    }
  }

  if (failed) {
    if (check) { console.error('Run `npm run sync-translation-keys` and commit the result. Do not write a `<field>Key` by hand: mark the field `x-krateo-translatable` and generate it.') }
    process.exit(1)
  }
  console.log(check ? `every translatable field in ${files.length} schemas has its key sibling` : `added ${added} key siblings across ${files.length} schemas`)
}

void run()
