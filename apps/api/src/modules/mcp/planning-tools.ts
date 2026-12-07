import { z } from 'zod';
import type { PlanningService } from '../planning/application/planning.service.js';
import {
  allocationsInput,
  closeInput,
  overrideInput,
  reasonInput,
  refreshInput,
  versionInput,
} from '../planning/application/planning.schemas.js';
import { identifier, planningMonth, tool } from './tool.js';

export function planningTools(plans: PlanningService) {
  const monthInput = z.strictObject({ month: planningMonth });
  const line = { ...identifier, lineId: z.string().min(1).max(80) };
  return [
    tool(
      'get_month_overview',
      'Read totalMonthlyExpenses and availableAfterExpenses including recorded spending, its distinct categories, the original planned availability, scheduled payments and transfers without creating a plan.',
      'read',
      monthInput,
      (user, { month }) => plans.overview(user, month),
    ),
    tool(
      'get_saved_plan',
      'Read a previously saved monthly plan.',
      'read',
      monthInput,
      (user, { month }) => plans.get(user, month),
    ),
    tool(
      'get_plan_trend',
      'Read up to six months of saved plan history ending in the given month.',
      'read',
      monthInput,
      (user, { month }) => plans.trend(user, month),
    ),
    tool(
      'list_plan_revisions',
      'List saved revisions of one plan.',
      'read',
      z.strictObject({ ...identifier, page: z.number().int().min(1).max(100000).default(1) }),
      (user, { id, page }) => plans.history(user, id, page),
    ),
    tool(
      'get_plan_revision',
      'Read a particular historical snapshot.',
      'read',
      z.strictObject({ ...identifier, revision: z.number().int().positive() }),
      (user, { id, revision }) => plans.revision(user, id, revision),
    ),
    tool(
      'generate_plan',
      'Generate or return the existing draft or closed plan for a month.',
      'write',
      monthInput,
      (user, { month }) => plans.generate(user, month),
    ),
    tool(
      'override_plan_line',
      'Override a draft line for this month with a reason.',
      'write',
      overrideInput.extend(line),
      (user, { id, lineId, ...args }) => plans.override(user, id, lineId, args),
    ),
    tool(
      'restore_plan_line',
      'Remove an override and restore the original inputs.',
      'write',
      reasonInput.extend(line),
      (user, { id, lineId, ...args }) => plans.restore(user, id, lineId, args),
    ),
    tool(
      'set_plan_allocations',
      'Replace draft allocations with the supplied distribution.',
      'write',
      allocationsInput.extend(identifier),
      (user, { id, ...args }) => plans.allocations(user, id, args),
    ),
    tool(
      'suggest_plan_allocations',
      'Calculate and save suggested draft allocations.',
      'write',
      versionInput.extend(identifier),
      (user, { id, expectedVersion }) => plans.suggest(user, id, expectedVersion),
    ),
    tool(
      'preview_plan_refresh',
      'Review changes and conflicts before refreshing a draft.',
      'read',
      versionInput.extend(identifier),
      (user, { id, expectedVersion }) => plans.refreshPreview(user, id, expectedVersion),
    ),
    tool(
      'refresh_plan',
      'Apply a reviewed refresh using its fingerprint and conflict decisions.',
      'write',
      refreshInput.extend(identifier),
      (user, { id, ...args }) => plans.refresh(user, id, args),
    ),
    tool(
      'close_plan',
      'Close a reconciled draft. A shortfall requires explicit acknowledgement.',
      'write',
      closeInput.extend(identifier),
      (user, args) => plans.close(user, args.id, args.expectedVersion, args.acknowledgeShortfall),
    ),
    tool(
      'reopen_plan',
      'Reopen a closed month with a reason, preserving the closed revision.',
      'write',
      reasonInput.extend(identifier),
      (user, args) => plans.reopen(user, args.id, args.expectedVersion, args.reason),
    ),
  ];
}
