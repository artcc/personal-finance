// Each PNG chunk carries the CRC-32 of its type and payload.
function pngChunk(type: string, payload: Uint8Array) {
  const chunk = new Uint8Array(12 + payload.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, payload.length);
  chunk.set(new TextEncoder().encode(type), 4);
  chunk.set(payload, 8);
  let crc = 0xffffffff;
  for (const byte of chunk.subarray(4, chunk.length - 4)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  view.setUint32(chunk.length - 4, crc ^ 0xffffffff);
  return chunk;
}

// Encode the canvas pixels in the static, 8-bit RGBA format used by writes and exports.
export async function encodeThumbnail({
  width,
  height,
  data,
}: {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}): Promise<string> {
  if (width < 1 || height < 1 || width > 96 || height > 96 || data.length !== width * height * 4) {
    throw new Error('Invalid thumbnail dimensions');
  }
  const header = new Uint8Array(13);
  const dimensions = new DataView(header.buffer);
  dimensions.setUint32(0, width);
  dimensions.setUint32(4, height);
  header.set([8, 6], 8);
  const stride = width * 4;
  const rows = new Uint8Array((1 + stride) * height);
  for (let y = 0; y < height; y++) {
    // Filter byte 0 precedes each unmodified row.
    rows.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }
  const compressed = new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'));
  const png = new Blob([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', new Uint8Array(await new Response(compressed).arrayBuffer())),
    pngChunk('IEND', new Uint8Array()),
  ]);
  return btoa(String.fromCharCode(...new Uint8Array(await png.arrayBuffer())));
}
