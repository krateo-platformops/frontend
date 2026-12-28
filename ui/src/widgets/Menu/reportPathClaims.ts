import type { PathClaim } from './navModel'

/** The claims already written to the console in this page's life, by path and claimants: a re-render says nothing again. */
const reported = new Set<string>()

/** Forgets what was reported. For tests: a page's life is one load. */
export const forgetReportedPathClaims = (): void => { reported.clear() }

/** The one line for a contested path: which page opens, which others claimed the same path. */
export const pathClaimMessage = ({ claimants, path }: PathClaim): string => {
  const [opens, ...others] = claimants
  return `Menu: the path ${path} is claimed by ${claimants.length} pages (${claimants.join(', ')}). `
    + `${opens} opens; ${others.join(', ')} ${others.length === 1 ? 'does' : 'do'} not. `
    + 'Give each page its own nav-path, or remove the copies.'
}

/** Writes each contested path to the console once (a defect of what installed the pages, not of the viewer's session). */
export const reportPathClaims = (claims: readonly PathClaim[]): void => {
  for (const claim of claims) {
    const signature = `${claim.path}\u0000${claim.claimants.join('\u0000')}`
    if (reported.has(signature)) { continue }
    reported.add(signature)
    console.warn(pathClaimMessage(claim))
  }
}
