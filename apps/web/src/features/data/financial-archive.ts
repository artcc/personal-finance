import {
  BlobReader,
  BlobWriter,
  Uint8ArrayReader,
  Uint8ArrayWriter,
  ZipReader,
  ZipWriter,
} from '@zip.js/zip.js/lib/zip-core-native.js';
import { ApiError } from '../../lib/api-error';

const maximumBytes = 32 * 1024 * 1024;
const maximumPngBytes = (64 * 1024 * 3) / 4;
const manifestName = 'data.json';
const assetPath = /^assets\/[a-f0-9]{64}\.png$/;
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
type Document = Record<string, unknown>;

function object(value: unknown): Document {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new ApiError('INVALID_DATA_FILE');
  return value as Document;
}

function* imageRows(document: Document) {
  const data = object(document.data);
  for (const key of ['accounts', 'incomeSources']) {
    const rows = data[key];
    if (!Array.isArray(rows)) throw new ApiError('INVALID_DATA_FILE');
    for (const row of rows) yield object(row);
  }
}

function checkSize(size: number) {
  if (size > maximumBytes) throw new ApiError('DATA_FILE_TOO_LARGE');
}

async function pngPath(bytes: Uint8Array<ArrayBuffer>) {
  if (!pngSignature.every((byte, index) => bytes[index] === byte))
    throw new ApiError('INVALID_DATA_FILE');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hash = Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `assets/${hash}.png`;
}

export async function createFinancialArchive(json: Blob): Promise<Blob> {
  checkSize(json.size);
  const document = object(JSON.parse(await json.text()));
  const writer = new ZipWriter(new BlobWriter('application/zip'), { useWebWorkers: false });
  const paths = new Map<string, string>();
  let assetBytes = 0;
  for (const row of imageRows(document)) {
    if (row.image === undefined) continue;
    if (row.image === null) {
      row.imageRef = null;
    } else {
      if (typeof row.image !== 'string' || row.image.length > 64 * 1024)
        throw new ApiError('INVALID_DATA_FILE');
      let path = paths.get(row.image);
      if (!path) {
        const bytes = Uint8Array.from(atob(row.image), (char) => char.charCodeAt(0));
        path = await pngPath(bytes);
        paths.set(row.image, path);
        assetBytes += bytes.length;
        await writer.add(path, new Uint8ArrayReader(bytes), { level: 0 });
      }
      row.imageRef = path;
    }
    delete row.image;
  }
  const manifest = new Blob([JSON.stringify({ ...document, archiveVersion: 1 })]);
  checkSize(manifest.size + assetBytes);
  await writer.add(manifestName, new BlobReader(manifest));
  const archive = await writer.close();
  checkSize(archive.size);
  return archive;
}

async function unpackArchive(file: Blob): Promise<Document> {
  const reader = new ZipReader(new BlobReader(file), {
    strictness: 'strict',
    checkCrc32: true,
    useWebWorkers: false,
  });
  const images = new Map<string, string>();
  let document: Document | undefined;
  let total = 0;
  try {
    for await (const entry of reader.getEntriesGenerator()) {
      const { filename, uncompressedSize } = entry;
      if (entry.directory || entry.encrypted) throw new ApiError('INVALID_DATA_FILE');
      const manifest = filename === manifestName;
      if (!manifest && (!assetPath.test(filename) || uncompressedSize > maximumPngBytes))
        throw new ApiError('INVALID_DATA_FILE');
      if (images.size >= 50_000 && !manifest) throw new ApiError('DATA_FILE_TOO_LARGE');
      total += uncompressedSize;
      checkSize(total);
      const bytes = await entry.getData(new Uint8ArrayWriter());
      if (manifest) {
        document = object(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
      } else {
        if ((await pngPath(bytes)) !== filename) throw new ApiError('INVALID_DATA_FILE');
        images.set(filename, btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')));
      }
    }
  } finally {
    await reader.close();
  }
  if (!document) throw new ApiError('INVALID_DATA_FILE');
  if (document.archiveVersion !== 1) throw new ApiError('INCOMPATIBLE_DATA_FILE');
  delete document.archiveVersion;
  const used = new Set<string>();
  let encodedImageBytes = 0;
  for (const row of imageRows(document)) {
    if ('image' in row) throw new ApiError('INVALID_DATA_FILE');
    if (!('imageRef' in row)) continue;
    const ref = row.imageRef;
    if (ref === null) {
      row.image = null;
    } else {
      if (typeof ref !== 'string') throw new ApiError('INVALID_DATA_FILE');
      const image = images.get(ref);
      if (!image) throw new ApiError('INVALID_DATA_FILE');
      used.add(ref);
      // Bound the restored document even if thousands of rows share a single thumbnail.
      encodedImageBytes += image.length;
      checkSize(encodedImageBytes);
      row.image = image;
    }
    delete row.imageRef;
  }
  if (used.size !== images.size) throw new ApiError('INVALID_DATA_FILE');
  checkSize(new Blob([JSON.stringify(document)]).size);
  return document;
}

export async function readFinancialFile(file: Blob): Promise<Document> {
  checkSize(file.size);
  const signature = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (signature[0] === 0x50 && signature[1] === 0x4b) return unpackArchive(file);
  return object(JSON.parse(await file.text()));
}
