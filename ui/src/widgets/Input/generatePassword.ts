/**
 * A password for someone who will be told it once: 20 characters of an alphabet without the pairs people
 * misread when they copy it by eye (0/O, 1/l/I). Drawn from the browser's CSPRNG; a draw outside the
 * largest whole multiple of the alphabet is thrown away, so no character is likelier than another.
 */
const range = (from: string, to: string): string[] =>
  Array.from({ length: to.charCodeAt(0) - from.charCodeAt(0) + 1 }, (_, offset) => String.fromCharCode(from.charCodeAt(0) + offset))
/** Letters and digits, less the characters people misread when they copy by eye: 0 O 1 l I. */
export const PASSWORD_ALPHABET = [...range('A', 'Z'), ...range('a', 'z'), ...range('0', '9')].filter((char) => !'0O1lI'.includes(char)).join('')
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
