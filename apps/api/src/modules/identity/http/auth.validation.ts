import { UnprocessableEntityException } from '@nestjs/common';
import { z } from 'zod';
import { thumbnailSchema } from '../../../shared/application/thumbnail.js';

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());
export const passwordSchema = z.string().min(12).max(128);
export const loginSchema = z.object({ email: emailSchema, password: passwordSchema }).strict();
// PostgreSQL text accepts Unicode scalar values except NUL. Keep valid surrogate pairs together.
export const displayNamePattern =
  '^(?:[^\\u0000\\uD800-\\uDFFF]|[\\uD800-\\uDBFF][\\uDC00-\\uDFFF])+$';
const displayName = z.string().trim().min(1).max(80).regex(new RegExp(displayNamePattern));
export const registerSchema = loginSchema.extend({ displayName });
export const profileSchema = z
  .strictObject({ displayName: displayName.optional(), photo: thumbnailSchema })
  .refine((value) => value.displayName !== undefined || value.photo !== undefined);

export function parseAuthInput<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new UnprocessableEntityException({ code: 'INVALID_AUTH_INPUT' });
  return result.data;
}
