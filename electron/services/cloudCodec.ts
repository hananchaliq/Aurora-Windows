import zlib from 'zlib';

const MAX_DECOMPRESSED_BYTES = 256 * 1024; // 256 KB safety cap against decompression bombs
const MAX_INPUT_CHARS = 64 * 1024;

function normalizeBase64(b64: string): string {
  const cleaned = b64.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = cleaned.length % 4;
  return pad === 0 ? cleaned : cleaned + '='.repeat(4 - pad);
}

/**
 * Compresses UTF-8 string using RFC 1951 Raw Deflate (level 9) + Base64.
 * Byte-for-byte compatible with:
 * - Swift: `(data as NSData).compressed(using: .zlib)`
 * - Kotlin: `Deflater(Deflater.BEST_COMPRESSION, nowrap = true)`
 */
export function deflateRawBase64(utf8Text: string): string {
  if (typeof utf8Text !== 'string' || utf8Text.length > MAX_INPUT_CHARS * 4) {
    throw new Error('Invalid sync payload size');
  }
  const input = Buffer.from(utf8Text, 'utf8');
  const compressed = zlib.deflateRawSync(input, { level: zlib.constants.Z_BEST_COMPRESSION });
  return compressed.toString('base64');
}

/**
 * Decompresses Base64-encoded RFC 1951 Raw Deflate bytes back to UTF-8 string.
 * Enforces `maxOutputLength` to safely reject decompression bombs.
 */
export function inflateRawBase64(base64Input: string): string {
  if (typeof base64Input !== 'string' || base64Input.length === 0 || base64Input.length > MAX_INPUT_CHARS) {
    throw new Error('Invalid compressed sync payload');
  }
  const normalized = normalizeBase64(base64Input);
  const raw = Buffer.from(normalized, 'base64');
  const inflated = zlib.inflateRawSync(raw, { maxOutputLength: MAX_DECOMPRESSED_BYTES });
  return inflated.toString('utf8');
}
