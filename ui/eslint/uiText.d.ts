export const UI_TEXT_MESSAGE: string
export const UI_TEXT_SELECTORS: Record<'childBranch' | 'childExpression' | 'jsxText' | 'propExpression' | 'propLiteral', string>
export const uiTextConfig: {
  files: string[]
  ignores: string[]
  name: string
  rules: { 'no-restricted-syntax': ['error', ...(string | { message: string; selector: string })[]] }
}
