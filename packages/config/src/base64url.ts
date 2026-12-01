/**
 * Base64url (RFC 4648 §5, no padding) for ASCII strings.
 *
 * Written out because the Scriptable runtime (JavaScriptCore) doesn't promise `atob`/`btoa`,
 * `TextEncoder` or `Buffer`. Config codes only ever contain ASCII.
 */
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const LOOKUP: Record<string, number> = Object.fromEntries([...ALPHABET].map((c, i) => [c, i]));

export function encodeBase64Url(ascii: string): string {
  let out = "";
  for (let i = 0; i < ascii.length; i += 3) {
    const bytes = [ascii.charCodeAt(i), ascii.charCodeAt(i + 1), ascii.charCodeAt(i + 2)];
    for (const [j, byte] of bytes.entries()) {
      if (i + j < ascii.length && !(byte >= 0 && byte <= 127)) {
        throw new Error("encodeBase64Url only accepts ASCII text.");
      }
    }
    const [a = 0, b = 0, c = 0] = bytes.map((byte) => (Number.isNaN(byte) ? 0 : byte));
    const n = (a << 16) | (b << 8) | c;
    const remaining = ascii.length - i;
    out += ALPHABET[(n >> 18) & 63];
    out += ALPHABET[(n >> 12) & 63];
    if (remaining > 1) out += ALPHABET[(n >> 6) & 63];
    if (remaining > 2) out += ALPHABET[n & 63];
  }
  return out;
}

/** Returns null for anything that isn't valid unpadded base64url of ASCII text. */
export function decodeBase64Url(encoded: string): string | null {
  if (encoded.length % 4 === 1) return null;
  let out = "";
  for (let i = 0; i < encoded.length; i += 4) {
    const chunk = encoded.slice(i, i + 4);
    const values: number[] = [];
    for (const char of chunk) {
      const value = LOOKUP[char];
      if (value === undefined) return null;
      values.push(value);
    }
    const [a = 0, b = 0, c = 0, d = 0] = values;
    const n = (a << 18) | (b << 12) | (c << 6) | d;
    const bytes = [(n >> 16) & 255, (n >> 8) & 255, n & 255].slice(0, chunk.length - 1);
    for (const byte of bytes) {
      if (byte > 127) return null;
      out += String.fromCharCode(byte);
    }
  }
  return out;
}
