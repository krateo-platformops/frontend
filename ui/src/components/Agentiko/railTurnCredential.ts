/**
 * Which step-up level, if any, the last rail turn was STARTED with. It is what lets a refusal that comes
 * despite a sent credential be told from one that comes because none was sent: the first is a verification
 * that did not take effect (another dialog cannot help), the second asks for one. Kept apart from transport.ts
 * so the step-up hook can read it without importing the transport. Holds a level's name, never a token.
 */
let sentAcr: string | undefined
let serial = 0

export const noteTurnCredential = (acr: string | undefined): void => {
  sentAcr = acr
  serial += 1
}

/** Counts turn starts, so something can be done at most once per turn. */
export const turnSerial = (): number => serial

export const turnCredentialAcr = (): string | undefined => sentAcr
