import { z } from 'zod';
import type { AccountsService } from '../accounts/application/accounts.service.js';
import type { IncomeService } from '../income/application/income.service.js';
import { salaryMaximum } from '../income/domain/income.js';
import type { CommitmentsService } from '../commitments/application/commitments.service.js';
import {
  accountListSchema,
  accountInputSchema,
  archiveSchema,
  sourceArchiveSchema,
  versionSchema,
  sourceListSchema,
  listSchema,
  paymentListSchema,
  incomeDefinitionSchema,
  commitmentDefinitionSchema,
} from '../../shared/application/financial-input.js';
import { thumbnailSchema } from '../../shared/application/thumbnail.js';
import { identifier, planningMonth, tool } from './tool.js';

export function configurationTools(
  accounts: AccountsService,
  income: IncomeService,
  commitments: CommitmentsService,
) {
  const name = z.string().trim().min(1).max(120);
  const destinationKind = z.enum(['account', 'space']);
  const recurrence = z.enum(['monthly', 'once']);
  const incomeInput = z.strictObject({
    recurrence,
    input: incomeDefinitionSchema,
    image: thumbnailSchema,
  });
  const commitmentInput = z.strictObject({ input: commitmentDefinitionSchema });
  return [
    tool(
      'list_accounts',
      'Find accounts, including their versions and optional archive month.',
      'read',
      accountListSchema,
      (user, args) => accounts.list(user, args),
    ),
    tool(
      'list_spaces',
      'Find spaces belonging to one account.',
      'read',
      accountListSchema.extend(identifier),
      (user, { id, ...query }) => accounts.spaces(user, id, query),
    ),
    tool(
      'create_account',
      'Create a financial destination in the workspace currency.',
      'write',
      accountInputSchema,
      (user, args) => accounts.create(user, args),
    ),
    tool(
      'update_account',
      'Update an account at its observed version.',
      'write',
      accountInputSchema.extend({ ...identifier, expectedVersion: versionSchema }),
      (user, { id, expectedVersion, ...args }) => accounts.update(user, id, args, expectedVersion),
    ),
    tool(
      'create_space',
      'Create a space inside an account.',
      'write',
      z.strictObject({ accountId: z.uuid(), name }),
      (user, { accountId, name }) => accounts.createSpace(user, accountId, name),
    ),
    tool(
      'rename_space',
      'Rename an existing space.',
      'write',
      z.strictObject({ ...identifier, name, expectedVersion: versionSchema }),
      (user, { id, name, expectedVersion }) =>
        accounts.updateSpace(user, id, name, expectedVersion),
    ),
    tool(
      'preview_destination_archive',
      'Check affected spaces and references before archiving an account or space.',
      'read',
      z.strictObject({ ...identifier, kind: destinationKind, archivedFromMonth: planningMonth }),
      async (user, { id, kind, archivedFromMonth }) => {
        const preview = await accounts.preview(user, id, archivedFromMonth, kind === 'space');
        return { ...preview, spaceIds: preview.spaces.map((space) => space.id) };
      },
    ),
    tool(
      'archive_destination',
      'Archive the reviewed account or space from the specified month.',
      'write',
      archiveSchema.extend({ ...identifier, kind: destinationKind }),
      (user, { id, kind, ...args }) => accounts.archive(user, id, args, kind === 'space'),
    ),
    tool(
      'list_income',
      'List recurring income sources or one-off entries with totals.',
      'read',
      sourceListSchema.extend({ recurrence }),
      (user, { recurrence, ...query }) => income.list(user, query, recurrence),
    ),
    tool(
      'get_income',
      'Read an income source and its effective-dated revisions.',
      'read',
      listSchema.extend(identifier),
      (user, { id, ...query }) => income.detail(user, id, query),
    ),
    tool(
      'preview_income',
      'Calculate expected cash, tax reserve and spendable income without saving.',
      'read',
      z.strictObject({ input: incomeDefinitionSchema }),
      (_user, { input }) => income.preview(input),
    ),
    tool(
      'preview_salary_terms',
      'Calculate the maximum annual salary including bonus.',
      'read',
      incomeDefinitionSchema
        .pick({ annualGrossSalary: true, maximumBonusRate: true })
        .required({ annualGrossSalary: true }),
      (_user, args) => salaryMaximum(args.annualGrossSalary, args.maximumBonusRate),
    ),
    tool(
      'create_income',
      'Create recurring income or a one-off income entry.',
      'write',
      incomeInput,
      (user, args) => income.create(user, args.input, args.recurrence, args.image),
    ),
    tool(
      'revise_income',
      'Revise the specified recurring income or one-off entry.',
      'write',
      incomeInput.extend({ ...identifier, expectedVersion: versionSchema }),
      (user, args) =>
        income.revise(user, args.id, args.input, args.expectedVersion, args.recurrence, args.image),
    ),
    tool(
      'archive_income',
      'Archive an income source from an effective month.',
      'write',
      sourceArchiveSchema.extend(identifier),
      (user, { id, ...args }) => income.archive(user, id, args),
    ),
    tool(
      'list_commitments',
      'List and filter scheduled payments and commitments.',
      'read',
      paymentListSchema,
      (user, args) => commitments.list(user, args),
    ),
    tool(
      'get_commitment',
      'Read a commitment and its effective-dated revisions.',
      'read',
      listSchema.extend(identifier),
      (user, { id, ...query }) => commitments.detail(user, id, query),
    ),
    tool(
      'preview_commitment',
      'Calculate a commitment projection for a month without saving.',
      'read',
      commitmentInput.extend({ month: planningMonth }),
      (_user, args) => commitments.preview(args.input, args.month),
    ),
    tool(
      'create_commitment',
      'Create a commitment and its payment schedule.',
      'write',
      commitmentInput,
      (user, args) => commitments.create(user, args.input),
    ),
    tool(
      'revise_commitment',
      'Save an effective-dated commitment revision.',
      'write',
      commitmentInput.extend({ ...identifier, expectedVersion: versionSchema }),
      (user, args) => commitments.revise(user, args.id, args.input, args.expectedVersion),
    ),
    tool(
      'archive_commitment',
      'Archive a commitment from an effective month.',
      'write',
      sourceArchiveSchema.extend(identifier),
      (user, { id, ...args }) => commitments.archive(user, id, args),
    ),
  ];
}
