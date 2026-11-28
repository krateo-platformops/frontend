/**
 * The directive-error trampoline's detector (see AgentikoProvider `finalize`).
 *
 * The model intermittently FUNCTION-CALLS a portal verb instead of writing it as a fenced directive;
 * kagent then answers "Tool '<verb>' not found" as agent text and nothing drives. This names that
 * failure and builds the re-prompt. It is restricted to the KNOWN portal verbs so a real tool typo
 * is never swallowed.
 */

const PORTAL_VERBS = 'navigate|setExtras|openDrawer|openModal|prefillForm|runAction|previewBlueprint|previewPage|previewRestDef|explainUpgradeImpact|describeResource|patchField|applyResourceSet|publishRestDef|controllerStart|controllerPlace|controllerMapVerb|controllerSetIdentifiers|controllerSetStatusFields|controllerRemoveKind|controllerBindId|controllerSetExcludedFields|controllerSetItemsPath|controllerSetConfigurationFields'

const TOOL_NOT_FOUND = new RegExp(`\\bTool ['"\`]?(${PORTAL_VERBS})['"\`]? (?:is |was )?not found`, 'i')

/** The re-prompt that asks for the SAME action as a fenced directive, or null when the text has no such error. */
export const toolNotFoundNudge = (replyText: string): string | null => {
  const match = TOOL_NOT_FOUND.exec(replyText)
  if (!match) {
    return null
  }
  const [, verb] = match
  return `Your previous turn tried to CALL \`${verb}\` as a function — it failed with "tool not found". \`${verb}\` is NOT a tool; it is a portal directive you REQUEST by WRITING a fenced code block in your reply TEXT (per the portal capabilities protocol you were given). Re-issue the SAME action now as a fenced portal directive block — do not call any tool by that name.`
}
