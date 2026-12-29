/**
 * THE UI-TEXT GUARD (issue #317), held to account.
 *
 *   1. Its selectors fire: each is given the snippet it exists for, through the real ESLint with the
 *      real rule config, and must report; and text that is not prose (a key cap in <kbd>, a token in
 *      <code>, a translated message, a class name) must not. A guard that cannot see is refused.
 *   2. It applies where it must: the repo's own config puts it on the ControllerBuilder's components,
 *      which are not exempt by directory.
 *   3. Every declared exception gives its reason (`eslint-disable-next-line no-restricted-syntax -- <why>`),
 *      none is a blanket disable of the rule, and they are listed here so each can be read with its why.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import tsParser from '@typescript-eslint/parser'
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

import { TOAST_SELECTORS, uiTextConfig, uiTextToastConfig, UI_TEXT_MESSAGE, UI_TEXT_SELECTORS } from '../../eslint/uiText.js'

const SRC = join(__dirname, '..')

const eslint = new ESLint({
  overrideConfig: [{
    files: ['**/*.tsx'],
    languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: uiTextConfig.rules,
  }],
  overrideConfigFile: true,
})

const reports = async (code: string): Promise<string[]> => {
  const [result] = await eslint.lintText(code, { filePath: join(SRC, 'pages', 'ControllerBuilder', 'Probe.tsx') })
  return result.messages.filter((message) => message.message === UI_TEXT_MESSAGE).map((message) => message.message)
}

const tsEslint = new ESLint({
  overrideConfig: [{
    files: ['**/*.ts'],
    languageOptions: { parser: tsParser },
    rules: uiTextToastConfig.rules,
  }],
  overrideConfigFile: true,
})

// A template literal's own `${` inside a plain string trips no-template-curly-in-string, so the probes build it.
const DOLLAR = '$'

const reportsInTs = async (code: string): Promise<string[]> => {
  const [result] = await tsEslint.lintText(code, { filePath: join(SRC, 'hooks', 'Probe.ts') })
  return result.messages.filter((message) => message.message === UI_TEXT_MESSAGE).map((message) => message.message)
}

describe('the selectors fire on the text they exist for', () => {
  it.each([
    ['jsxText', '<p>Save the draft</p>'],
    ['childExpression', "<p>{'Save the draft'}</p>"],
    ['childBranch', "<p>{busy ? 'Saving…' : 'Save'}</p>"],
    ['childBranch', "<p>{done && 'Done'}</p>"],
    ['propLiteral', "<Button title='Close the draft' />"],
    ['propExpression', "<Button aria-label={'Close the draft'} />"],
    ['ariaLabelKey', "{ 'aria-label': 'Diagram, scrolls sideways', role: 'region' }"],
    ['propObject', "{ message: 'Upload failed' }"],
    ['propObject', `{ title: \`Saved ${DOLLAR}{count} items\` }`],
    ['fallbackSentence', "label || 'Review the draft'"],
    ['fallbackSentence', "error?.message || 'The request did not complete'"],
    ['fallbackSentence', "title ?? 'Nothing to show here'"],
    ['fallbackSentence', "label || 'Review →'"],
  ] as const)('%s: %s', async (name, code) => {
    expect(Object.keys(UI_TEXT_SELECTORS)).toContain(name)
    expect(await reports(`const x = ${code}`)).not.toEqual([])
  })

  // The toast and modal calls: antd's notification.*, message.*, Modal.*. Each selector is given the call it exists
  // for, in a .tsx probe (the JSX rule) and in a .ts probe (the toast-only rule that covers hooks and helpers).
  it.each([
    ['toastArgument', "message.error('Something went wrong here')"],
    ['toastArgument', ['notification.success(`Saved ', DOLLAR, '{count} items`)'].join('')],
    ['toastObject', "notification.warning({ message: 'Nothing to export', placement: 'bottomLeft' })"],
    ['toastObject', "Modal.confirm({ content: 'Delete this draft', okText: 'Delete', title: 'Are you sure' })"],
  ] as const)('%s: %s', async (name, code) => {
    expect(Object.keys(TOAST_SELECTORS)).toContain(name)
    expect(await reports(`const x = () => { ${code} }`)).not.toEqual([])
    expect(await reportsInTs(`export const x = () => { ${code} }`)).not.toEqual([])
  })

  it.each([
    '<kbd>Enter</kbd>',
    '<code>templates/</code>',
    "<p>{t('app.controller.empty.title')}</p>",
    "<p className='card title'>{t('app.x.y.z')}</p>",
    "<p data-testid='probe'>{count}</p>",
    '<span> * </span>',
    "<Button title={t('app.a.b.c')} />",
    "{ title: 'app.shell.navigation-unavailable.error.title' }",
    "{ 'aria-label': t('app.a.b.c') }",
    "{ message: t('app.a.b.c') }",
    "notification.error({ message: t('app.a.b.c') })",
    "message.error(t('app.a.b.c'))",
    "notification.info({ placement: 'bottomLeft' })",
    "label || t('app.a.b.c')",
    "kind || 'Pod'",
    "name || 'default'",
    "path || 'app.shell.x.y'",
    'a || b',
  ])('does not flag %s', async (code) => {
    expect(await reports(`const x = ${code}`)).toEqual([])
  })

  it('flags a fallback sentence in a .ts file, which no JSX selector would see', async () => {
    expect(await reportsInTs("export const x = (e) => e.message || 'Unknown error occurred'")).not.toEqual([])
    expect(await reportsInTs("export const x = (e) => e.message || t('app.common.error.unknown')")).toEqual([])
  })

  it('does not flag an object property in a .ts file that is not a toast (an agent-facing answer is not UI: see uiText.js)', async () => {
    expect(await reportsInTs("export const x = { message: 'no Agentiko provider answered, so nothing was started' }")).toEqual([])
  })
})

describe('it applies to .ts files too, for toast and modal calls', () => {
  it('the repo config puts the toast selectors on a hook', async () => {
    const real = new ESLint()
    const config = await real.calculateConfigForFile(join(SRC, 'hooks', 'useGetEvents.ts')) as { rules?: Record<string, unknown> }
    const rule = JSON.stringify(config.rules?.['no-restricted-syntax'])
    for (const selector of Object.values(TOAST_SELECTORS)) { expect(rule).toContain(JSON.stringify(selector).slice(1, 60)) }
  })
})

describe('it applies to the ControllerBuilder like every other directory', () => {
  it('the repo config puts the rule on a ControllerBuilder component', async () => {
    const real = new ESLint()
    const config = await real.calculateConfigForFile(join(SRC, 'pages', 'ControllerBuilder', 'KindInspector.tsx')) as { rules?: Record<string, unknown> }
    const rule = config.rules?.['no-restricted-syntax'] as unknown[] | undefined
    expect(JSON.stringify(rule)).toContain(UI_TEXT_MESSAGE)
  })
})

const sourcesOf = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name)
  if (entry.isDirectory()) { return entry.name === 'node_modules' ? [] : sourcesOf(path) }
  return /\.(ts|tsx)$/.test(entry.name) ? [path] : []
})

describe('every declared exception says why', () => {
  const found = sourcesOf(SRC).flatMap((path) => readFileSync(path, 'utf8').split('\n').flatMap((line, index) => (
    /eslint-disable[^\n]*no-restricted-syntax/.test(line) ? [{ file: relative(SRC, path), line: line.trim(), number: index + 1 }] : []
  )))
  // The rule is shared with other restrictions, so only the UI-text ones are read: a UI-text exception is
  // one in a .tsx component.
  const uiText = found.filter((entry) => entry.file.endsWith('.tsx') && !entry.file.endsWith('.test.tsx'))

  it('finds the exceptions it is meant to list', () => {
    expect(uiText.length).toBeGreaterThan(0)
  })

  it.each(uiText.map((entry) => [`${entry.file}:${entry.number}`, entry.line] as const))('%s gives a reason', (_where, line) => {
    expect(line).toMatch(/eslint-disable-next-line no-restricted-syntax -- \S.{9,}/)
  })

  it('has no blanket disable of the rule', () => {
    expect(uiText.filter((entry) => !entry.line.includes('eslint-disable-next-line'))).toEqual([])
  })

  it('lists the exceptions (a reader sees them all here: change this list with the exception)', () => {
    expect(uiText.map((entry) => entry.file).sort()).toEqual([
      'components/BlastRadius/BlastRadiusConfirm.tsx',
      'pages/BlueprintBuilder/EdgeInspector.tsx',
      'pages/BlueprintBuilder/NodeInspector.tsx',
      'pages/ControllerBuilder/ControllerCanvas.tsx',
      'pages/PageBuilder/DataBindingModal.tsx',
      'pages/PageBuilder/DataBindingModal.tsx',
      'pages/PageBuilder/DataBindingModal.tsx',
      'pages/PageBuilder/DataBindingModal.tsx',
      'widgets/Form/ReviewSummary.tsx',
    ])
  })
})
