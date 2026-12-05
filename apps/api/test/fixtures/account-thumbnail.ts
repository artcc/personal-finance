import { randomBytes } from 'node:crypto';
import { encodeThumbnail } from '../../../web/src/features/finance/thumbnail.js';

// One opaque green pixel, encoded as an RGBA PNG.
export const accountThumbnail =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGOQaHD4DwADZAHY4hyFrAAAAABJRU5ErkJggg==';

export function detailedThumbnail() {
  const width = 96;
  const height = 96;
  return encodeThumbnail({
    width,
    height,
    data: new Uint8ClampedArray(randomBytes(width * height * 4)),
  });
}
