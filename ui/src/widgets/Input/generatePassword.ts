/**
 * A password for someone who will be told it once: 20 characters of an alphabet without the pairs people
 * misread when they copy it by eye (0/O, 1/l/I). Drawn from the browser's CSPRNG; a draw outside the
 * largest whole multiple of the alphabet is thrown away, so no character is likelier than another.
 */
export const PASSWORD_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
export const GENERATED_PASSWORD_LENGTH = 20

export const generatePassword = (random: (bytes: Uint8Array) => Uint8Array = (bytes) => crypto.getRandomValues(bytes)): string => {
  const limit = 256 - (256 % PASSWORD_ALPHABET.length)
  let out = ''
  while (out.length < GENERATED_PASSWORD_LENGTH) {
    for (const byte of random(new Uint8Array(GENERATED_PASSWORD_LENGTH))) {
      if (byte < limit && out.length < GENERATED_PASSWORD_LENGTH) { out += PASSWORD_ALPHABET[byte % PASSWORD_ALPHABET.length] }
    }
  }
  return out
}
