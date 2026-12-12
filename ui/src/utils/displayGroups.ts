/**
 * The groups worth showing a person: their real ones, without authn's markers.
 *
 * A session's `groups` carry markers authn adds itself: `krateo:principal:human` on every person's token
 * (authn docs/behavior.md, "the human marker") and `krateo:loa:<n>` on a step-up credential. Kubernetes' own
 * `system:` groups are not a person's either (authn refuses to issue one from any login).
 *
 * THE PREFIX IS NOT HIDDEN WHOLE. authn reserves `krateo:` generally, but its docs (api.md,
 * `PlatformGroupNotAllowed`) say a `krateo:` group "carries platform rights" and comes from identities an
 * administrator provisions (a basic User, a ServiceAccount mapping). That is a real group a person holds, so only
 * the two marker families are hidden: `krateo:principal:` and `krateo:loa:`. Those are exactly the groups authn
 * adds itself and strips from every identity source (authn guard.go, checkPlatformGroups); platform roles such as
 * `krateo:services` or `krateo:cdc:…`, which an administrator can grant a basic User, stay visible on that profile.
 *
 * Display only. The stored groups, and everything that reads them, are unchanged.
 */
const MARKER_PREFIXES = ['krateo:principal:', 'krateo:loa:', 'system:'] as const

export const displayGroups = (groups: readonly string[] | undefined): string[] =>
  (groups ?? []).filter((group) => !MARKER_PREFIXES.some((prefix) => group.startsWith(prefix)))
