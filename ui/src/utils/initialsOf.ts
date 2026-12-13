/**
 * The initials an avatar shows for a person without a photo: the first letter of up to the first two
 * words of the name, upper-cased ("Ada Admin" is "AA", "tess" is "T"). One rule for the header's
 * account menu and the profile page, so the same person is the same two letters in both.
 */
export const initialsOf = (name: string): string => name
  .trim()
  .split(' ')
  .map((word) => word[0]?.toUpperCase())
  .slice(0, 2)
  .join('')
