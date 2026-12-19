// Unified transport contract: newline-delimited JSON messages.
// Used identically by Socket.IO, in-process (pass & play) and Bluetooth RFCOMM transports.
export const encode = (obj) => JSON.stringify(obj) + "\n";

export function createDecoder(onMessage) {
  let buf = "";
  return (chunk) => {
    buf += chunk;
    if (buf.length > 262144) buf = "";
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        onMessage(JSON.parse(line));
      } catch {
        /* ignore malformed line */
      }
    }
  };
}

export const TIME_CONTROLS = {
  "3+0": { base: 180, inc: 0 },
  "10+0": { base: 600, inc: 0 },
  unlimited: null,
};

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function genCode(len = 6) {
  let out = "";
  const c = globalThis.crypto;
  const bytes = c && c.getRandomValues ? c.getRandomValues(new Uint8Array(len)) : null;
  for (let i = 0; i < len; i++) {
    const n = bytes ? bytes[i] : Math.floor(Math.random() * 256);
    out += ALPHABET[n % ALPHABET.length];
  }
  return out;
}
