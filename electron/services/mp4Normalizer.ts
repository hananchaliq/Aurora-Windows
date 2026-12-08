import fs from 'fs';

/**
 * ISO/IEC 14496-12 MP4 Fragmented Duration Normalizer (exact 1:1 port from Aurora iOS):
 * Zeroes `mvhd` (v0=16, v1=24), `tkhd` (v0=20, v1=28), and `mdhd` (v0=16, v1=24)
 * ONLY inside fragmented MP4 containers containing an `mvex` box so media engines
 * report exact 1.0x duration without double-counting moov + moof fragments.
 */
export function normalizeFragmentedMP4Buffer(input: Buffer): { buffer: Buffer; didPatch: boolean } {
  const bytes = Buffer.from(input);
  let didPatch = false;

  let offset = 0;
  while (offset + 8 <= bytes.length) {
    const { boxEnd, headerLen, boxType } = parseBoxHeader(bytes, offset, bytes.length);
    if (boxEnd <= offset + headerLen || boxEnd > bytes.length) break;

    if (boxType === 'moov') {
      if (containsBoxType(bytes, offset + headerLen, boxEnd, 'mvex')) {
        if (zeroMoovDurations(bytes, offset + headerLen, boxEnd)) {
          didPatch = true;
        }
      }
      break;
    }
    offset = boxEnd;
  }

  return { buffer: bytes, didPatch };
}

export function normalizeFragmentedMP4File(filePath: string): boolean {
  try {
    const raw = fs.readFileSync(filePath);
    const { buffer, didPatch } = normalizeFragmentedMP4Buffer(raw);
    if (didPatch) {
      fs.writeFileSync(filePath, buffer);
    }
    return didPatch;
  } catch {
    return false;
  }
}

function parseBoxHeader(
  bytes: Buffer,
  start: number,
  limit: number
): { boxEnd: number; headerLen: number; boxType: string } {
  if (start + 8 > limit) return { boxEnd: limit, headerLen: 0, boxType: '' };
  const rawSize = bytes.readUInt32BE(start);
  const boxType = bytes.toString('ascii', start + 4, start + 8);
  if (rawSize === 0) {
    return { boxEnd: limit, headerLen: 8, boxType };
  }
  if (rawSize === 1) {
    if (start + 16 > limit) return { boxEnd: limit, headerLen: 0, boxType: '' };
    const extSize = Number(bytes.readBigUInt64BE(start + 8));
    return { boxEnd: Math.min(limit, start + extSize), headerLen: 16, boxType };
  }
  return { boxEnd: Math.min(limit, start + rawSize), headerLen: 8, boxType };
}

function containsBoxType(bytes: Buffer, start: number, end: number, target: string): boolean {
  let pos = start;
  while (pos + 8 <= end) {
    const { boxEnd, headerLen, boxType } = parseBoxHeader(bytes, pos, end);
    if (boxEnd <= pos + headerLen) break;
    if (boxType === target) return true;
    pos = boxEnd;
  }
  return false;
}

function zeroMoovDurations(bytes: Buffer, start: number, end: number): boolean {
  let patched = false;
  let pos = start;
  while (pos + 8 <= end) {
    const { boxEnd, headerLen, boxType } = parseBoxHeader(bytes, pos, end);
    if (boxEnd <= pos + headerLen) break;
    const contentStart = pos + headerLen;

    if (boxType === 'mvhd' || boxType === 'mdhd') {
      if (zeroFullBoxDuration(bytes, contentStart, boxEnd, 16, 24)) patched = true;
    } else if (boxType === 'tkhd') {
      if (zeroFullBoxDuration(bytes, contentStart, boxEnd, 20, 28)) patched = true;
    } else if (boxType === 'trak' || boxType === 'mdia') {
      if (zeroMoovDurations(bytes, contentStart, boxEnd)) patched = true;
    }
    pos = boxEnd;
  }
  return patched;
}

function zeroFullBoxDuration(
  bytes: Buffer,
  contentStart: number,
  boxEnd: number,
  v0Offset: number,
  v1Offset: number
): boolean {
  if (contentStart + 4 > boxEnd) return false;
  const version = bytes[contentStart];
  if (version !== 0 && version !== 1) return false;
  const fieldStart = contentStart + (version === 0 ? v0Offset : v1Offset);
  const fieldLen = version === 0 ? 4 : 8;
  if (fieldStart + fieldLen > boxEnd) return false;

  let nonZero = false;
  for (let i = fieldStart; i < fieldStart + fieldLen; i++) {
    if (bytes[i] !== 0) {
      nonZero = true;
      bytes[i] = 0;
    }
  }
  return nonZero;
}
