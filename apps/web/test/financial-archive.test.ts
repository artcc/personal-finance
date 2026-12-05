import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  BlobReader,
  BlobWriter,
  TextWriter,
  ZipReader,
  ZipWriter,
} from '@zip.js/zip.js/lib/zip-core-native.js';
import { accountThumbnail, detailedThumbnail } from '../../api/test/fixtures/account-thumbnail';
import { createFinancialArchive, readFinancialFile } from '../src/features/data/financial-archive';

const png = Buffer.from(accountThumbnail, 'base64');
const path = `assets/${createHash('sha256').update(png).digest('hex')}.png`;
const json = (value: unknown) => new Blob([JSON.stringify(value)]);
const data = {
  accounts: [
    { id: 'a', image: accountThumbnail },
    { id: 'b', image: null },
  ],
  incomeSources: [{ id: 's', image: accountThumbnail }, { id: 'old' }],
  monthlyPlans: [{ month: '2026-02', version: 3 }],
};
async function archiveWith(reference: string | null, assetName?: string) {
  const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
  const manifest = {
    archiveVersion: 1,
    data: { accounts: [{ imageRef: reference }], incomeSources: [] },
  };
  await writer.add('data.json', new BlobReader(json(manifest)));
  if (assetName) await writer.add(assetName, new BlobReader(new Blob([png])));
  return writer.close();
}

describe('Financial ZIP portability', () => {
  it('stores shared PNGs once and restores the exact thumbnail for each account and income source', async () => {
    const document = {
      format: 'personal-finance',
      formatVersion: 1,
      data: {
        ...data,
        incomeSources: [...data.incomeSources, { id: 'second', image: await detailedThumbnail() }],
      },
    };
    const archive = await createFinancialArchive(json(document));
    const reader = new ZipReader(new BlobReader(archive), { useWebWorkers: false });
    const entries = await reader.getEntries();
    expect(entries).toHaveLength(3);
    expect(entries.some((entry) => entry.filename === path)).toBe(true);
    const manifest = entries.find((entry) => entry.filename === 'data.json');
    if (!manifest || manifest.directory) throw new Error('Missing manifest');
    const text = await manifest.getData(new TextWriter());
    expect(text).not.toContain(accountThumbnail);
    expect(JSON.parse(text).data.accounts[0]).toEqual({ id: 'a', imageRef: path });
    await reader.close();
    expect(await readFinancialFile(archive)).toEqual(document);
    expect(await readFinancialFile(json(document))).toEqual(document);
  });
  it('reads legacy JSON without images and exports an image-free ZIP', async () => {
    const document = { formatVersion: 1, data: { accounts: [{ id: 'a' }], incomeSources: [] } };
    expect(await readFinancialFile(json(document))).toEqual(document);
    expect(await readFinancialFile(await createFinancialArchive(json(document)))).toEqual(document);
  });
  it('rejects missing, mismatched and unreferenced assets', async () => {
    const wrong = `assets/${'0'.repeat(64)}.png`;
    for (const archive of [
      await archiveWith(path),
      await archiveWith(wrong, wrong),
      await archiveWith(null, path),
    ]) {
      await expect(readFinancialFile(archive)).rejects.toThrow('INVALID_DATA_FILE');
    }
  });
  it('rejects expanded image references larger than the JSON import limit', async () => {
    const image = await detailedThumbnail();
    const bytes = Buffer.from(image, 'base64');
    const name = `assets/${createHash('sha256').update(bytes).digest('hex')}.png`;
    const writer = new ZipWriter(new BlobWriter(), { useWebWorkers: false });
    await writer.add(name, new BlobReader(new Blob([bytes])));
    await writer.add(
      'data.json',
      new BlobReader(
        json({
          archiveVersion: 1,
          data: {
            accounts: Array.from({ length: 1000 }, () => ({ imageRef: name })),
            incomeSources: [],
          },
        }),
      ),
    );
    await expect(readFinancialFile(await writer.close())).rejects.toThrow('DATA_FILE_TOO_LARGE');
  });
});
