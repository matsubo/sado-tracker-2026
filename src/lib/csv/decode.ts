const utf8 = new TextDecoder("utf-8", { fatal: true });
const shiftJis = new TextDecoder("shift_jis");

/**
 * The result export was Shift_JIS through the 2026 race; by 2026-12-02 the
 * timing site serves it as UTF-8, and history files downloaded earlier stay
 * Shift_JIS. Text that is valid UTF-8 is read as UTF-8, anything else as
 * Shift_JIS. Node and modern browsers ship both decoders, so no dependency is
 * needed.
 */
export function decodeExport(buffer: ArrayBuffer | ArrayBufferView): string {
  try {
    return utf8.decode(buffer);
  } catch {
    return shiftJis.decode(buffer);
  }
}
