import { z } from 'zod';
import type { InvestmentsService } from '../investments/application/investments.service.js';
import type { FinancingService } from '../financing/application/financing.service.js';
import {
  resourceKinds,
  type RecordLifecycle,
} from '../../shared/infrastructure/record-lifecycle.js';
import {
  listSchema,
  sourceArchiveSchema,
  versionSchema,
} from '../../shared/application/financial-input.js';
import {
  financingCreateSchema,
  financingMetadataSchema,
  reportSchema,
  investmentListSchema,
  investmentCreateSchema,
  investmentMetadataSchema,
  planningLinkSchema,
  movementWriteSchema,
  movementCorrectionSchema,
  assetReasonSchema,
  openingEstimateSchema,
} from '../../shared/application/asset-input.js';
import { identifier, tool } from './tool.js';

export function assetTools(
  financing: FinancingService,
  investments: InvestmentsService,
  lifecycle: RecordLifecycle,
) {
  const idInput = z.strictObject(identifier);
  const pages = listSchema.extend(identifier);
  const versioned = { ...identifier, expectedVersion: versionSchema };
  const movement = { ...identifier, entryId: z.uuid() };
  return [
    tool(
      'list_financings',
      'List financings and outstanding debt.',
      'read',
      listSchema,
      (user, args) => financing.list(user, args),
    ),
    tool(
      'get_financing',
      'Read financing details and its planning link.',
      'read',
      idInput,
      (user, { id }) => financing.detail(user, id),
    ),
    tool(
      'create_financing',
      'Create a financing with its linked commitment.',
      'write',
      financingCreateSchema,
      (user, args) => financing.create(user, args),
    ),
    tool(
      'update_financing',
      'Update financing metadata at its observed version.',
      'write',
      financingMetadataSchema.extend(versioned),
      (user, { id, expectedVersion, ...args }) => financing.update(user, id, args, expectedVersion),
    ),
    tool(
      'list_debt_reports',
      'Read dated outstanding debt reports.',
      'read',
      pages,
      (user, { id, ...args }) => financing.reports(user, id, args),
    ),
    tool(
      'record_debt_balance',
      'Record a known outstanding balance on a date.',
      'write',
      reportSchema.extend(identifier),
      (user, { id, ...args }) => financing.report(user, id, args),
    ),
    tool(
      'list_investments',
      'List investment positions with per-position average purchase prices and separate portfolio totals.',
      'read',
      investmentListSchema,
      (user, args) => investments.list(user, args),
    ),
    tool(
      'get_investment',
      'Read a position, its planning link and the weighted average price per unit of recorded purchases.',
      'read',
      idInput,
      (user, { id }) => investments.detail(user, id),
    ),
    tool(
      'estimate_opening_amount',
      'Estimate scheduled contributions without recording a movement.',
      'read',
      openingEstimateSchema,
      (_user, args) => investments.estimate(args),
    ),
    tool(
      'create_investment',
      'Create a contribution- or unit-tracked position.',
      'write',
      investmentCreateSchema,
      (user, args) => investments.create(user, args),
    ),
    tool(
      'update_investment',
      'Update investment metadata and planning link.',
      'write',
      investmentMetadataSchema.extend({ ...versioned, planning: planningLinkSchema.nullable() }),
      (user, { id, expectedVersion, ...args }) =>
        investments.update(user, id, args, expectedVersion),
    ),
    tool(
      'list_movements',
      'Read actual investment movements and corrections.',
      'read',
      pages,
      (user, { id, ...args }) => investments.entries(user, id, args),
    ),
    tool(
      'record_movement',
      'Record a known movement. Retry only with the original expectedVersion; on conflict read the movement history.',
      'write',
      movementWriteSchema.extend(identifier),
      (user, args) => investments.writeEntry(user, args.id, args.expectedVersion, args.input),
    ),
    tool(
      'correct_movement',
      'Replace a movement, preserving the correction history.',
      'write',
      movementCorrectionSchema.extend(movement),
      (user, args) =>
        investments.writeEntry(
          user,
          args.id,
          args.expectedVersion,
          args.input,
          args.entryId,
          args.reason,
        ),
    ),
    tool(
      'void_movement',
      'Void a movement with a reason.',
      'write',
      assetReasonSchema.extend(movement),
      (user, args) =>
        investments.voidEntry(user, args.id, args.entryId, args.expectedVersion, args.reason),
    ),
    tool(
      'list_valuations',
      'Read dated investment valuations.',
      'read',
      pages,
      (user, { id, ...args }) => investments.valuations(user, id, args),
    ),
    tool(
      'record_valuation',
      'Record a known investment valuation on a date.',
      'write',
      reportSchema.extend(identifier),
      (user, { id, ...args }) => investments.value(user, id, args.expectedVersion, args),
    ),
    tool(
      'archive_asset',
      'Archive a financing or investment with its linked planning version.',
      'write',
      sourceArchiveSchema.extend({
        ...identifier,
        kind: z.enum(['investment', 'financing']),
        planningVersion: versionSchema.nullable(),
      }),
      (user, args) =>
        lifecycle.archiveAsset(
          user,
          args.kind,
          args.id,
          args.expectedVersion,
          args.archivedFromMonth,
          args.planningVersion,
        ),
    ),
    tool(
      'delete_unused_record',
      'Permanently remove one eligible financial record at its observed version.',
      'write',
      z.strictObject({ ...versioned, kind: z.enum(resourceKinds) }),
      (user, args) => lifecycle.remove(user, args.kind, args.id, args.expectedVersion),
    ),
  ];
}
