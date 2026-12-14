import { t } from '../i18n'

import { displayGroups } from './displayGroups'
import { getUserInfo } from './getUserInfo'

/**
 * The one line a person copies for their administrator when a page will not open: where they were, who they
 * are, when, and which portal build. Never the technical message of an exception (that stays in the console):
 * an administrator needs the address, the identity and the time to find the cause in the logs.
 *
 * Every part is left out when it is not known, so the line never carries an empty "groups:" or a made-up name.
 * `extra` is for a part only the caller knows (the navigation's object and the HTTP status).
 */
export const buildSupportDetails = ({ extra, now = new Date(), path }: { extra?: readonly string[]; now?: Date; path: string }): string => {
  const { groups, username } = getUserInfo()
  const shownGroups = displayGroups(groups)
  // 2026-12-14T14:32:09.123Z -> 2026-12-14 14:32 UTC
  const time = `${now.toISOString().slice(0, 16).replace('T', ' ')} UTC`
  return [
    path,
    ...(extra ?? []),
    username || undefined,
    shownGroups.length > 0 ? t('app.shell.errors.details.groups', { groups: shownGroups.join(', ') }) : undefined,
    time,
    t('app.shell.errors.details.build', { build: __APP_BUILD__ }),
  ].filter(Boolean).join(' · ')
}
