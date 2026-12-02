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
 *   - a string literal that holds words in a prop that carries text a person reads: title, label,
 *     placeholder, aria-label, alt, description, help, tooltip, message, okText, cancelText, emptyText,
 *     header, text.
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
const NOT_CODE = 'JSXElement:not([openingElement.name.name=/^(code|kbd|pre)$/])'

export const UI_TEXT_MESSAGE = 'UI text belongs in the message catalog (src/i18n/en.json), read through t(). A token the user must match, a code sample or a brand name is a declared exception: eslint-disable-next-line no-restricted-syntax -- <the reason>.'

/** The selectors, by what they catch (exported so the guard test can check each one fires). */
export const UI_TEXT_SELECTORS = {
  childBranch: `${NOT_CODE} > JSXExpressionContainer > :matches(ConditionalExpression, LogicalExpression) > Literal[value=/${WORDS}/]`,
  childExpression: `${NOT_CODE} > JSXExpressionContainer > Literal[value=/${WORDS}/]`,
  jsxText: `${NOT_CODE} > JSXText[value=/${WORDS}/]`,
  propExpression: `JSXAttribute[name.name=/^${TEXT_PROPS}$/] > JSXExpressionContainer > Literal[value=/${WORDS}/]`,
  propLiteral: `JSXAttribute[name.name=/^${TEXT_PROPS}$/] > Literal[value=/${WORDS}/]`,
}

export const uiTextConfig = {
  files: ['src/**/*.tsx'],
  ignores: ['**/*.test.tsx', '**/__fixtures__/**', '**/*.stories.tsx'],
  name: 'UI text comes from the catalog',
  rules: {
    'no-restricted-syntax': [
      'error',
      'WithStatement',
      ...Object.values(UI_TEXT_SELECTORS).map((selector) => ({ message: UI_TEXT_MESSAGE, selector })),
    ],
  },
}
