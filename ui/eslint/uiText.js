// @ts-check

/**
 * NO HARD-CODED UI TEXT in a component (issue #317). Every sentence a person reads comes from the
 * message catalog, so a new one that does not is a lint error here instead of a string nobody can translate.
 *
 * What it flags, in every non-test `.tsx` file:
 *   - JSX text that holds words (two letters or more), anywhere but inside `<code>`, `<kbd>` or `<pre>`,
 *     whose content is an identifier, a key cap or a sample, not prose;
 *   - a string literal that holds words as a JSX child expression (`{'Undo'}`), or as a branch of a
 *     conditional or logical expression there (`{busy ? 'Saving…' : 'Save'}`, `{done && 'Done'}`);
 *   - a capitalised phrase on the right of `||` or `??` (a fallback sentence), wherever it ends up;
 *   - a string literal that holds words in a prop that carries text a person reads: title, label,
 *     placeholder, aria-label, alt, description, help, tooltip, message, okText, cancelText, emptyText,
 *     header, text.
 *
 * Beyond JSX, it also flags prose in the objects a component builds (`propObject`: message, description, title,
 * okText, cancelText, content) and in the arguments of a toast or modal call (`TOAST_SELECTORS`: antd's
 * `notification.*`, `message.*`, `Modal.*`), which is not JSX and which the first version never saw. The
 * toast selector also runs on .ts files (a hook or helper raises toasts too).
 *
 * DELIBERATELY NOT COVERED: object properties in .ts files other than toast arguments. A `{ message: '...' }` an
 * agent bridge answers with (useBlueprintAuthoringBuses, controllerVerbs) is an instruction to the model, not UI, and
 * `{ description: ... }` in a draft-kind plugin or a chart's metadata is data; flagging them would bury the real hits.
 * A text the person reads that is built in such a helper must still go through t() (tableExportRun's messages did).
 *
 * It is not a full proof: a sentence built in a variable and rendered later is not seen (the Builder host's
 * were found by this rule and then by reading the file). Nothing here is exempt by directory — the
 * ControllerBuilder's own components are held to it like every other.
 *
 * A DECLARED EXCEPTION is an `eslint-disable-next-line no-restricted-syntax -- <reason>` and nothing else.
 * uiTextExceptions.test.ts fails a disable of this rule that gives no reason, and lists the exceptions in
 * one place, so each can be read with its reason. An exception is for text that is not prose: a literal
 * token the user must type or match, a code sample, a brand name, an identifier a schema defines.
 */
const WORDS = '[A-Za-z]{2,}'
const TEXT_PROPS = '(title|label|placeholder|aria-label|alt|description|help|tooltip|message|okText|cancelText|emptyText|header|text)'
const OBJECT_TEXT_KEYS = '(message|description|title|okText|cancelText|content)'
const PROSE = `/^(?!app\\.[a-z0-9-]+\\.)[^]*${WORDS}/`
const NOT_CODE = 'JSXElement:not([openingElement.name.name=/^(code|kbd|pre)$/])'

export const UI_TEXT_MESSAGE = 'UI text belongs in the message catalog (src/i18n/en.json), read through t(). A token the user must match, a code sample or a brand name is a declared exception: eslint-disable-next-line no-restricted-syntax -- <the reason>.'

/** The selectors, by what they catch (exported so the guard test can check each one fires). */
export const UI_TEXT_SELECTORS = {
  // The same name written as an object key and spread onto an element: `{ 'aria-label': 'Diagram', role: 'region' }`.
  ariaLabelKey: `Property[key.value='aria-label'] > :matches(Literal.value[value=${PROSE}], TemplateLiteral.value[quasis.0.value.raw=${PROSE}])`,
  childBranch: `${NOT_CODE} > JSXExpressionContainer > :matches(ConditionalExpression, LogicalExpression) > Literal[value=/${WORDS}/]`,
  childExpression: `${NOT_CODE} > JSXExpressionContainer > Literal[value=/${WORDS}/]`,
  // A sentence that is the fallback of `||` or `??`: `label || 'Review →'`, `error?.message || 'The request did not
  // complete'`. It reaches a person wherever the value is rendered, in any prop or variable, which the selectors
  // above cannot follow. A capitalised phrase of two words or more (the second may be a symbol: 'Review →'); a single word, a key or a token is not one.
  fallbackSentence: `LogicalExpression[operator=/^(\\|\\||\\?\\?)$/] > Literal.right[value=/^[A-Z][a-z]+\\s+\\S/]`,
  jsxText: `${NOT_CODE} > JSXText[value=/${WORDS}/]`,
  propExpression: `JSXAttribute[name.name=/^${TEXT_PROPS}$/] > JSXExpressionContainer > Literal[value=/${WORDS}/]`,
  propLiteral: `JSXAttribute[name.name=/^${TEXT_PROPS}$/] > Literal[value=/${WORDS}/]`,
  // Text in an object a component builds: \`{ message: 'Upload failed' }\`, \`{ title: \`Saved \${n}\` }\`. A catalog key
  // (\`'app.shell.x.y'\`, held in a table and read through t() later) is not prose.
  propObject: `Property[key.name=/^${OBJECT_TEXT_KEYS}$/] > :matches(Literal[value=${PROSE}], TemplateLiteral[quasis.0.value.raw=${PROSE}])`,
}

/** The toast and modal calls, whose text arguments the JSX selectors never saw; they also apply in .ts files (a hook or helper raises toasts too). */
const TOAST_CALL = 'CallExpression[callee.object.name=/^(message|notification|modal|Modal)$/][callee.property.name=/^(success|error|warning|info|open|confirm|warn|loading)$/]'
export const TOAST_SELECTORS = {
  toastArgument: `${TOAST_CALL} > :matches(Literal[value=${PROSE}], TemplateLiteral[quasis.0.value.raw=${PROSE}])`,
  toastObject: `${TOAST_CALL} > ObjectExpression > Property[key.name=/^${OBJECT_TEXT_KEYS}$/] > :matches(Literal[value=${PROSE}], TemplateLiteral[quasis.0.value.raw=${PROSE}])`,
}

/** The same rule for .ts files, reduced to the toast/modal calls (see TOAST_SELECTORS) and a fallback sentence. */
export const uiTextToastConfig = {
  files: ['src/**/*.ts'],
  ignores: ['**/*.test.ts', '**/__fixtures__/**'],
  name: 'Toast and modal text comes from the catalog',
  rules: { 'no-restricted-syntax': ['error', ...[...Object.values(TOAST_SELECTORS), UI_TEXT_SELECTORS.fallbackSentence].map((selector) => ({ message: UI_TEXT_MESSAGE, selector }))] },
}

export const uiTextConfig = {
  files: ['src/**/*.tsx'],
  ignores: ['**/*.test.tsx', '**/__fixtures__/**', '**/*.stories.tsx', '**/*TestHarness.tsx'],
  name: 'UI text comes from the catalog',
  rules: {
    'no-restricted-syntax': [
      'error',
      'WithStatement',
      ...Object.values(UI_TEXT_SELECTORS).map((selector) => ({ message: UI_TEXT_MESSAGE, selector })),
      ...Object.values(TOAST_SELECTORS).map((selector) => ({ message: UI_TEXT_MESSAGE, selector })),
    ],
  },
}
