import { Avatar } from 'antd'

import { initialsOf } from '../../utils/initialsOf'

/** The initials fill about this much of the avatar's height. */
const INITIALS_RATIO = 0.4

interface Props {
  /** The person's name is already said where the avatar stands: printed beside it, or the name of the button
   * around it. The photo then has nothing to add and is skipped by a screen reader; anywhere else it is
   * named after the person (WCAG 1.1.1). */
  decorative?: boolean
  /** The person's display name, or their username when they have none. */
  name: string
  /** A pixel size scales the initials with it; antd's named sizes keep antd's own. */
  size?: number | 'default'
  /** A photo. An empty string is no photo (authn's basic user can carry `avatarURL: ""`). */
  src?: string
}

/**
 * A person's avatar: their photo, or their initials when they have none. One component for the account
 * menu and the profile page, so the same person is the same two letters in both, and the letters are
 * sized to the circle: antd draws a plain-string child at its own small size, which left "AA" at 12px
 * inside a 200px avatar.
 */
const UserAvatar = ({ decorative = false, name, size = 'default', src }: Props) => (
  <Avatar alt={decorative ? '' : name} gap={2} size={size} src={src || undefined}>
    <span style={typeof size === 'number' ? { fontSize: Math.round(size * INITIALS_RATIO) } : undefined}>
      {initialsOf(name)}
    </span>
  </Avatar>
)

export default UserAvatar
