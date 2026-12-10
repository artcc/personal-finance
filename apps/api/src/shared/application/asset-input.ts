import { z } from 'zod';
import {
  commitmentDefinitionSchema,
  listSchema,
  moneySchema,
  versionSchema,
} from './financial-input.js';

export const planningLinkSchema = z
  .object({
    sourceId: z.uuid().nullable(),
    expectedVersion: versionSchema.nullable(),
    definition: commitmentDefinitionSchema.nullable(),
  })
  .strict();
export const financingMetadataSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    lender: z.string().trim().max(120).nullable(),
    originalPrincipal: moneySchema.nullable(),
  })
  .strict();
export const financingCreateSchema = financingMetadataSchema.extend({
  planning: planningLinkSchema,
});
export const reportSchema = z
  .object({ expectedVersion: versionSchema, asOf: z.iso.date(), amount: moneySchema })
  .strict();
export const investmentMetadataSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    platform: z.string().trim().max(120).nullable(),
    ticker: z.string().trim().max(30).nullable(),
    kind: z.enum(['fund', 'pension', 'crypto', 'other']),
  })
  .strict();
export const investmentCreateSchema = investmentMetadataSchema.extend({
  openingAmount: moneySchema.optional(),
  mode: z.enum(['contributions', 'units']),
  planning: planningLinkSchema.nullable(),
});
export const openingEstimateSchema = z
  .object({
    amount: moneySchema,
    startsOn: z.iso.date(),
    endsOn: z.iso.date().nullable(),
    dueDay: z.number().int().min(1).max(31).nullable(),
  })
  .strict()
  .refine((value) => !value.endsOn || value.endsOn >= value.startsOn);
export const investmentListSchema = listSchema.extend({
  kind: investmentMetadataSchema.shape.kind.optional(),
});
export type InvestmentListInput = z.output<typeof investmentListSchema>;
export const cryptoQuotesQuerySchema = z
  .object({
    investmentIds: z
      .string()
      .trim()
      .min(1)
      .max(924)
      .transform((value) => value.split(',').map((id) => id.trim()))
      .pipe(z.array(z.uuid()).min(1).max(25))
      .refine((ids) => new Set(ids).size === ids.length),
  })
  .strict();
export const movementSchema = z
  .object({
    date: z.iso.date(),
    kind: z.enum(['opening', 'contribution', 'withdrawal', 'buy', 'sell']),
    quantity: z
      .string()
      .regex(/^(0|[1-9]\d{0,11})(\.\d{1,8})?$/)
      .nullable(),
    amount: moneySchema.nullable(),
    note: z.string().trim().max(500).nullable(),
  })
  .strict();
export const movementWriteSchema = z
  .object({ expectedVersion: versionSchema, input: movementSchema })
  .strict();
export const movementCorrectionSchema = movementWriteSchema.extend({
  reason: z.string().trim().min(1).max(500),
});
export const assetReasonSchema = z
  .object({ expectedVersion: versionSchema, reason: z.string().trim().min(1).max(500) })
  .strict();
