import { randomUUID } from 'node:crypto';
import { accountThumbnail, detailedThumbnail } from './fixtures/account-thumbnail.js';
import { encodeThumbnail } from '../../web/src/features/finance/thumbnail.js';
import { inflateSync } from 'node:zlib';
import { accountInputSchema } from '../src/shared/application/financial-input.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { readExport } from '../src/modules/data-portability/infrastructure/export-data.js';
import type { FinancialTransaction } from '../src/shared/infrastructure/financial-write.js';
import { describe, expect, it, vi } from 'vitest';
import { DataService } from '../dist/modules/data-portability/application/data.service.js';
import { FinancialClock } from '../dist/shared/application/financial-clock.js';
import { readEnvironment } from '../dist/shared/environment.js';
import {
  DATA_FORMAT,
  DATA_VERSION,
  documentCounts,
  parseDocument,
} from '../src/modules/data-portability/application/document.js';
import type { FinancialDocument } from '../src/modules/data-portability/application/document.js';
import { validateDocument } from '../src/modules/data-portability/application/validate-document.js';
import { remapData } from '../src/modules/data-portability/application/remap-document.js';
import { calculatePlan, makeSnapshot } from '../src/modules/planning/domain/plan.js';
import { money } from '../src/shared/domain/money.js';
import { currencyScope } from '../src/shared/domain/currency.js';

function emptyDocument(): FinancialDocument {
  return {
    format: DATA_FORMAT,
    formatVersion: DATA_VERSION,
    exportedAt: '2026-09-14T12:00:00Z',
    currency: 'EUR',
    moneyEncoding: 'integer-cents-as-strings',
    data: {
      expenses: [],
      accounts: [],
      spaces: [],
      incomeSources: [],
      incomeRevisions: [],
      commitmentSources: [],
      commitmentRevisions: [],
      commitmentInstallments: [],
      financings: [],
      financingBalances: [],
      investments: [],
      investmentEntries: [],
      investmentValuations: [],
      monthlyPlans: [],
      monthlyPlanRevisions: [],
      financialEvents: [],
    },
  };
}

describe('Financial JSON file contract', () => {
  it('binds confirmation to the reviewed JSON while still accepting a legacy file', async () => {
    const current = emptyDocument();
    const legacy = JSON.parse(JSON.stringify(current));
    delete legacy.data.expenses;
    const store = {
      previewReplacement: vi.fn().mockResolvedValue('confirmation'),
      import: vi.fn(),
      export: vi.fn(),
      clear: vi.fn(),
      deletionVersion: vi.fn(),
    };
    const clock = new FinancialClock(
      readEnvironment({ NODE_ENV: 'test', DATABASE_URL: 'postgresql://unused@127.0.0.1:1/unused' }),
    );
    const service = new DataService(store, clock);
    const preview = await service.preview('owner', legacy);
    await expect(
      service.import('owner', current, preview.fingerprint, 'confirmation'),
    ).rejects.toThrow('IMPORT_PREVIEW_CHANGED');
    expect(store.import).not.toHaveBeenCalled();
    await service.import('owner', legacy, preview.fingerprint, 'confirmation');
    expect(store.import).toHaveBeenCalledWith(
      'owner',
      current,
      preview.fingerprint,
      'confirmation',
    );
  });
  it('accepts earlier exports and remaps expense history without changing recorded spending', () => {
    const doc = emptyDocument();
    const legacy = JSON.parse(JSON.stringify(doc));
    delete legacy.data.expenses;
    expect(parseDocument(legacy).data.expenses).toEqual([]);
    const row = {
      id: randomUUID(),
      month: '2026-03',
      name: 'Weekly shop',
      category: 'groceries' as const,
      amountCents: '8599',
      version: 2,
    };
    doc.data.expenses.push(row);
    doc.data.financialEvents.push({
      id: randomUUID(),
      entityType: 'expense',
      entityId: row.id,
      action: 'updated',
      payload: {},
      createdAt: doc.exportedAt,
    });
    const copied = remapData(parseDocument(doc).data);
    expect(copied.expenses[0]).toEqual({ ...row, id: copied.financialEvents[0]?.entityId });
    expect(copied.expenses[0]?.id).not.toBe(row.id);
    doc.data.expenses[0]!.date = '2026-03-07';
    expect(remapData(parseDocument(doc).data).expenses[0]?.date).toBe('2026-03-07');
    expect(() => validateDocument(doc, '2026-03-06')).toThrow('INVALID_DATA_FILE');
    expect(() => validateDocument(doc, '2026-03-07')).not.toThrow();
    doc.data.expenses[0]!.date = '2026-02-28';
    expect(() => validateDocument(doc, '2026-03-07')).toThrow('INVALID_DATA_FILE');
    expect(() => validateDocument(doc, '2026-02-28')).toThrow('INVALID_DATA_FILE');
    expect(() =>
      parseDocument({ ...doc, data: { ...doc.data, expenses: [{ ...row, amountCents: '0' }] } }),
    ).toThrow('INVALID_DATA_FILE');
  });
  it('accepts web thumbnails with transparency and full-sized detailed images', async () => {
    const account = { name: 'Bank', institution: null, reference: null, currency: 'EUR' };
    const pixel = Uint8ClampedArray.of(17, 91, 135, 120);
    const image = await encodeThumbnail({ width: 1, height: 1, data: pixel });
    expect(accountInputSchema.parse({ ...account, image }).image).toBe(image);
    const bytes = Buffer.from(image, 'base64');
    const idat = bytes.indexOf('IDAT');
    const compressed = bytes.subarray(idat + 4, idat + 4 + bytes.readUInt32BE(idat - 4));
    expect([...inflateSync(compressed)]).toEqual([0, ...pixel]);
    const large = await detailedThumbnail();
    expect(large.length).toBeGreaterThan(32 * 1024);
    expect(accountInputSchema.parse({ ...account, image: large }).image).toBe(large);
  });
  it('exports every financial model and all its stored fields except ownership IDs', async () => {
    const calls: string[] = [];
    const delegates: Record<string, unknown> = {
      user: { findUniqueOrThrow: () => ({ currency: 'EUR' }) },
    };
    const financialModels = Object.values(Prisma.ModelName).filter(
      (model) => model !== 'User' && model !== 'Credential' && model !== 'Session',
    );
    for (const model of financialModels) {
      const delegate = model.charAt(0).toLowerCase() + model.slice(1);
      delegates[delegate] = {
        findMany: ({ select }: { select: Record<string, boolean> }) => {
          const fields = Object.keys(Prisma[`${model}ScalarFieldEnum`]).filter(
            (name) => name !== 'userId',
          );
          expect(select).toEqual(Object.fromEntries(fields.map((name) => [name, true])));
          calls.push(model);
          return [];
        },
      };
    }
    const document = await readExport(delegates as unknown as FinancialTransaction, randomUUID());
    expect(calls.sort()).toEqual(financialModels.sort());
    expect(Object.keys(document.data)).toHaveLength(financialModels.length);
  });
  it('preserves the thumbnail bytes across JSON and rejects a corrupt or unsupported image', () => {
    const doc = emptyDocument();
    const input = {
      name: 'Bank',
      institution: null,
      reference: null,
      currency: 'EUR' as const,
      image: accountThumbnail,
    };
    doc.data.accounts.push({
      ...input,
      id: randomUUID(),
      version: 1,
      archivedFromMonth: null,
      createdAt: doc.exportedAt,
      updatedAt: doc.exportedAt,
    });
    expect(accountInputSchema.parse(input).image).toBe(accountThumbnail);
    expect(remapData(parseDocument(JSON.parse(JSON.stringify(doc))).data).accounts[0]?.image).toBe(
      accountThumbnail,
    );
    for (const invalid of [
      accountThumbnail.slice(0, -8),
      'https://example.test/image',
      'A'.repeat(65540),
    ]) {
      expect(accountInputSchema.safeParse({ ...input, image: invalid }).success).toBe(false);
      doc.data.accounts[0]!.image = invalid;
      expect(() => parseDocument(doc)).toThrow('INVALID_DATA_FILE');
    }
  });
  it('preserves an optional income image when remapping the source and rejects malformed images', () => {
    const doc = emptyDocument();
    const source = {
      id: randomUUID(),
      recurrence: 'monthly' as const,
      oneOffMonth: null,
      archivedFromMonth: null,
      version: 1,
    };
    doc.data.incomeSources.push(source);
    expect(remapData(parseDocument(doc).data).incomeSources[0]).not.toHaveProperty('image');
    doc.data.incomeSources = [{ ...source, image: accountThumbnail }];
    expect(remapData(parseDocument(doc).data).incomeSources[0]?.image).toBe(accountThumbnail);
    doc.data.incomeSources[0]!.image = 'invalid';
    expect(() => parseDocument(doc)).toThrow('INVALID_DATA_FILE');
  });
  it.each([undefined, 'insurance'] as const)(
    'preserves a payment with category %s when importing',
    (category) => {
      const doc = emptyDocument();
      const accountId = randomUUID();
      const sourceId = randomUUID();
      const createdAt = doc.exportedAt;
      doc.data.accounts.push({
        id: accountId,
        name: 'Bank',
        currency: 'EUR',
        reference: null,
        institution: null,
        version: 1,
        archivedFromMonth: null,
        createdAt,
        updatedAt: createdAt,
      });
      doc.data.commitmentSources.push({ id: sourceId, version: 1, archivedFromMonth: null });
      const period = {
        name: 'Cover',
        effectiveFromMonth: '2026-09',
        startsOn: '2026-09-01',
        endsOn: null,
      };
      const destination = { accountId, spaceId: null };
      doc.data.commitmentRevisions.push({
        ...period,
        ...destination,
        id: randomUUID(),
        sourceId,
        createdAt,
        version: 1,
        amountCents: '1000',
        calculationVersion: 'commitment-v1',
        input: {
          ...period,
          destination,
          kind: 'fixed',
          frequency: 'monthly',
          dueDay: null,
          amount: money(1000n),
          installments: [],
          ...(category && { category }),
        },
      });
      const imported = { ...doc, data: remapData(parseDocument(doc).data) };
      validateDocument(imported, '2026-09-14');
      const input = imported.data.commitmentRevisions[0]!.input;
      expect(input.category).toBe(category);
      expect('category' in input).toBe(category !== undefined);
    },
  );
  it.each(['USD', 'GBP', 'PLN', 'SEK'] as const)(
    'checks a %s file against its destination workspace and account currencies',
    (currency) => {
      const document = emptyDocument();
      document.currency = currency;
      expect(() => parseDocument(document)).toThrow('DATA_CURRENCY_MISMATCH');
      currencyScope.run(currency, () => {
        expect(parseDocument(document).currency).toBe(currency);
        document.data.accounts.push({
          id: randomUUID(),
          name: 'Mismatch',
          currency: 'EUR',
          institution: null,
          reference: null,
          version: 1,
          archivedFromMonth: null,
          createdAt: document.exportedAt,
          updatedAt: document.exportedAt,
        });
        expect(() => parseDocument(document)).toThrow('INVALID_DATA_FILE');
      });
    },
  );
  it('requires the exact supported file version and every collection', () => {
    expect(parseDocument(emptyDocument()).formatVersion).toBe(1);
    expect(() => parseDocument({ ...emptyDocument(), formatVersion: 2 })).toThrow(
      'INCOMPATIBLE_DATA_FILE',
    );
    expect(() => parseDocument({ ...emptyDocument(), data: {} })).toThrow('INVALID_DATA_FILE');
    expect(() => parseDocument({ ...emptyDocument(), credentials: [] })).toThrow(
      'INVALID_DATA_FILE',
    );
  });
  it('rejects dangling account relationships and repeated identifiers', () => {
    const document = emptyDocument();
    document.data.spaces.push({
      id: randomUUID(),
      accountId: randomUUID(),
      name: 'Invalid parent',
      version: 1,
      archivedFromMonth: null,
    });
    expect(() => validateDocument(document, '2026-09-14')).toThrow('INVALID_DATA_FILE');
    const account = {
      id: randomUUID(),
      name: 'Same account',
      currency: 'EUR' as const,
      institution: null,
      reference: null,
      version: 1,
      archivedFromMonth: null,
      createdAt: document.exportedAt,
      updatedAt: document.exportedAt,
    };
    document.data.spaces = [];
    document.data.accounts = [account, { ...account }];
    expect(() => validateDocument(document, '2026-09-14')).toThrow('INVALID_DATA_FILE');
  });
  it('checks allocation destinations independently of historical labels and calculated totals', () => {
    const document = emptyDocument();
    const id = randomUUID();
    const month = '2026-09';
    const snapshot = makeSnapshot(month, {
      fingerprint: 'a'.repeat(64),
      incomes: [],
      charges: [],
      destinations: [],
    });
    const accountId = randomUUID();
    document.data.accounts.push({
      id: accountId,
      name: 'Renamed account',
      institution: null,
      reference: null,
      currency: 'EUR',
      archivedFromMonth: null,
      version: 2,
      createdAt: document.exportedAt,
      updatedAt: document.exportedAt,
    });
    snapshot.allocations.push({
      id: 'remaining',
      purpose: 'remaining',
      amount: money(0n),
      remainder: true,
      sourceLineId: null,
      destination: {
        accountId,
        accountName: 'Historical name',
        reference: null,
        institution: null,
        spaceId: null,
        spaceName: null,
      },
    });
    document.data.monthlyPlans.push({
      id,
      month,
      version: 2,
      currentRevision: 1,
      createdAt: document.exportedAt,
    });
    document.data.monthlyPlanRevisions.push({
      id: randomUUID(),
      planId: id,
      number: 1,
      version: 2,
      state: 'closed',
      snapshot,
      summary: calculatePlan(snapshot).summary,
      expectedCashCents: '0',
      taxReserveCents: '0',
      chargesCents: '0',
      availabilityCents: '0',
      allocatedCashCents: '0',
      fundingGapCents: '0',
      reopenReason: null,
      createdAt: document.exportedAt,
      updatedAt: document.exportedAt,
      closedAt: document.exportedAt,
    });
    expect(() => validateDocument(document, '2026-09-14')).not.toThrow();
    snapshot.allocations[0]!.destination.accountId = randomUUID();
    expect(() => validateDocument(document, '2026-09-14')).toThrow('INVALID_DATA_FILE');
  });
  it.each(['salary', 'other'] as const)('validates one-off %s income and archives', (kind) => {
    const document = emptyDocument();
    const accountId = randomUUID();
    const sourceId = randomUUID();
    const period = {
      name: 'One-off income',
      effectiveFromMonth: '2026-08',
      startsOn: '2026-08-31',
      endsOn: null,
    };
    document.data.accounts.push({
      id: accountId,
      name: 'Payroll',
      institution: null,
      reference: null,
      currency: 'EUR',
      archivedFromMonth: '2026-09',
      version: 3,
      createdAt: document.exportedAt,
      updatedAt: document.exportedAt,
    });
    const space = {
      id: randomUUID(),
      accountId,
      name: 'Bills',
      archivedFromMonth: '2026-09',
      version: 2,
    };
    document.data.spaces.push(space);
    document.data.incomeSources.push({
      id: sourceId,
      recurrence: 'once',
      oneOffMonth: period.effectiveFromMonth,
      archivedFromMonth: null,
      version: 1,
    });
    const input = {
      ...period,
      destination: { accountId, spaceId: null },
      kind,
      netSalary: kind === 'salary' ? money(100n) : null,
      ...(kind === 'other' && { netAmount: money(100n) }),
      base: null,
      hours: null,
      hourlyRate: null,
      vatRate: '0',
      withholdingRate: '0',
      commissionRate: '0',
    };
    const revision = {
      ...period,
      id: randomUUID(),
      sourceId,
      version: 1,
      accountId,
      spaceId: null,
      input,
      baseCents: '100',
      vatCents: '0',
      withholdingCents: '0',
      commissionCents: '0',
      cashCents: '100',
      reserveCents: '0',
      spendableCents: '100',
      vatRate: '0',
      withholdingRate: '0',
      commissionRate: '0',
      hourlyRate: null,
      hours: null,
      calculationVersion: 'income-v1' as const,
      createdAt: document.exportedAt,
    };
    document.data.incomeRevisions.push(revision);
    const validate = () => validateDocument(parseDocument(document), '2026-09-14');
    expect(validate).not.toThrow();
    const restored = remapData(parseDocument(document).data);
    expect(restored.incomeRevisions[0]?.input).toEqual({
      ...input,
      destination: { accountId: restored.accounts[0]?.id, spaceId: null },
    });
    revision.spendableCents = '99';
    expect(validate).toThrow('INVALID_DATA_FILE');
    revision.spendableCents = '100';
    space.archivedFromMonth = '2026-10';
    expect.soft(validate, 'space outlives its account').toThrow('INVALID_DATA_FILE');
    space.archivedFromMonth = '2026-09';
    revision.startsOn = input.startsOn = '2026-09-01';
    expect.soft(validate, 'one-off starts after its month').toThrow('INVALID_DATA_FILE');
    revision.startsOn = input.startsOn = '2026-08-31';
    const source = document.data.incomeSources[0]!;
    source.recurrence = 'monthly';
    source.oneOffMonth = null;
    expect
      .soft(validate, 'monthly income continues after its account is archived')
      .toThrow('INVALID_DATA_FILE');
    source.archivedFromMonth = '2026-09';
    source.version = 2;
    expect(validate).not.toThrow();
    source.archivedFromMonth = null;
    const newAccountId = randomUUID();
    document.data.accounts.push({
      ...document.data.accounts[0]!,
      id: newAccountId,
      archivedFromMonth: null,
    });
    const next = {
      ...revision,
      id: randomUUID(),
      accountId: newAccountId,
      version: 2,
      effectiveFromMonth: '2026-09',
      input: {
        ...input,
        effectiveFromMonth: '2026-09',
        destination: { accountId: newAccountId, spaceId: null },
      },
    };
    document.data.incomeRevisions.unshift(next);
    expect(validate).not.toThrow();
    next.effectiveFromMonth = next.input.effectiveFromMonth = period.effectiveFromMonth;
    expect(validate).not.toThrow();
  });
  it('preserves the original ordering position and a single successor per corrected movement', () => {
    const document = emptyDocument();
    const investmentId = randomUUID();
    document.data.investments.push({
      id: investmentId,
      name: 'Fund',
      platform: null,
      ticker: null,
      kind: 'fund',
      mode: 'contributions',
      planningSourceId: null,
      version: 4,
      createdAt: document.exportedAt,
    });
    const original = {
      id: randomUUID(),
      investmentId,
      sequence: 2,
      orderSequence: 2,
      date: '2026-09-10',
      kind: 'contribution' as const,
      amountCents: '100',
      quantity: null,
      note: null,
      replacesId: null,
      createdAt: document.exportedAt,
      voidedAt: document.exportedAt,
      voidReason: 'Correction',
    };
    const second = { ...original, id: randomUUID(), sequence: 3, replacesId: original.id };
    const last = {
      ...second,
      id: randomUUID(),
      sequence: 4,
      replacesId: second.id,
      voidedAt: null,
      voidReason: null,
    };
    document.data.investmentEntries.push(last, original, second);
    const validate = () => validateDocument(parseDocument(document), '2026-09-14');
    expect(validate).not.toThrow();
    last.replacesId = original.id;
    expect.soft(validate, 'two corrections replace the same entry').toThrow('INVALID_DATA_FILE');
    last.replacesId = second.id;
    original.orderSequence = second.orderSequence = last.orderSequence = 1;
    expect
      .soft(validate, 'original movement has a different ordering position')
      .toThrow('INVALID_DATA_FILE');
  });
  it('remaps identifiers and links without changing user labels', () => {
    const document = emptyDocument();
    const accountId = randomUUID();
    const spaceId = randomUUID();
    document.data.accounts = [
      {
        id: accountId,
        name: accountId,
        currency: 'EUR',
        institution: null,
        reference: null,
        version: 1,
        archivedFromMonth: null,
        createdAt: document.exportedAt,
        updatedAt: document.exportedAt,
      },
    ];
    document.data.spaces = [
      { id: spaceId, accountId, name: 'Bills', version: 1, archivedFromMonth: null },
    ];
    const copied = remapData(document.data);
    expect(copied.accounts[0]?.id).not.toBe(accountId);
    expect(copied.accounts[0]?.name).toBe(accountId);
    expect(copied.spaces[0]?.accountId).toBe(copied.accounts[0]?.id);
    expect(document.data.accounts[0]?.id).toBe(accountId);
    expect(documentCounts(document).accounts).toBe(1);
  });
});
