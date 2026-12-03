import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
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
  it('checks the file denomination and account currency against the destination workspace', () => {
    const document = emptyDocument();
    document.currency = 'USD';
    expect(() => parseDocument(document)).toThrow('DATA_CURRENCY_MISMATCH');
    currencyScope.run('USD', () => {
      expect(parseDocument(document).currency).toBe('USD');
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
  });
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
