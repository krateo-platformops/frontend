export const UI_TEXT_MESSAGE: string
export const UI_TEXT_SELECTORS: Record<'childBranch' | 'childExpression' | 'jsxText' | 'propExpression' | 'propLiteral' | 'propObject', string>
export const TOAST_SELECTORS: Record<'toastArgument' | 'toastObject', string>
interface RuleConfig {
  files: string[]
  ignores: string[]
  name: string
  rules: { 'no-restricted-syntax': ['error', ...(string | { message: string; selector: string })[]] }
}
export const uiTextConfig: RuleConfig
export const uiTextToastConfig: RuleConfig
