import { crc32, inflateSync } from 'node:zlib';
import { z } from 'zod';

export const maxThumbnailLength = 64 * 1024;
export const thumbnailWriteBodyLimit = maxThumbnailLength + 4096;
const signature = Buffer.from('89504e470d0a1a0a', 'hex');

// Accept static RGB/RGBA PNG thumbnails, with bounded dimensions and decompressed size.
function isThumbnail(value: string): boolean {
  if (value.length > maxThumbnailLength) return false;
  const png = Buffer.from(value, 'base64');
  if (png.toString('base64') !== value || !png.subarray(0, 8).equals(signature)) return false;
  const pixels: Buffer[] = [];
  let stride = 0;
  let height = 0;
  for (let offset = 8; offset + 12 <= png.length;) {
    const length = png.readUInt32BE(offset);
    const end = offset + 8 + length;
    if (end + 4 > png.length || png.readUInt32BE(end) !== crc32(png.subarray(offset + 4, end)))
      return false;
    const type = png.toString('latin1', offset + 4, offset + 8);
    const data = png.subarray(offset + 8, end);
    if (offset === 8) {
      if (type !== 'IHDR' || length !== 13) return false;
      const width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (
        !width ||
        !height ||
        width > 96 ||
        height > 96 ||
        data[8] !== 8 ||
        (data[9] !== 2 && data[9] !== 6) ||
        data.readUIntBE(10, 3) !== 0
      )
        return false;
      stride = 1 + width * (data[9] === 6 ? 4 : 3);
    } else if (type === 'IDAT') {
      pixels.push(data);
    } else if (type === 'IEND') {
      if (length !== 0 || end + 4 !== png.length || !pixels.length) return false;
      try {
        const raw = inflateSync(Buffer.concat(pixels), { maxOutputLength: stride * height });
        if (raw.length !== stride * height) return false;
        for (let row = 0; row < height; row++) if (raw[row * stride]! > 4) return false;
        return true;
      } catch {
        return false;
      }
    } else if (!['sRGB', 'gAMA', 'cHRM', 'pHYs'].includes(type)) {
      return false;
    }
    offset = end + 4;
  }
  return false;
}

export const thumbnailSchema = z.string().max(maxThumbnailLength).refine(isThumbnail).nullish();
