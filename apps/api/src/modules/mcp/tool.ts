import { z } from 'zod';
import { ToolSchema, type Tool } from '@modelcontextprotocol/sdk/types.js';
import { FinancialError } from '../../shared/domain/financial-error.js';

export function tool<S extends z.ZodObject>(
  name: string,
  description: string,
  access: 'read' | 'write',
  schema: S,
  run: (userId: string, args: z.output<S>) => unknown,
) {
  const definition: Tool = {
    name,
    description,
    inputSchema: ToolSchema.shape.inputSchema.parse(z.toJSONSchema(schema, { io: 'input' })),
    annotations: { readOnlyHint: access === 'read', openWorldHint: false },
  };
  return {
    definition,
    access,
    call(userId: string, args: unknown) {
      const input = schema.safeParse(args);
      if (!input.success) throw new FinancialError('INVALID_FINANCIAL_INPUT');
      return run(userId, input.data);
    },
  };
}
export const identifier = { id: z.uuid() };
export const planningMonth = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
