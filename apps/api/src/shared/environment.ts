import { z } from 'zod';
import { isIP } from 'node:net';

export const ENVIRONMENT = Symbol('ENVIRONMENT');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().min(1).default('127.0.0.1'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    PLANNING_TIME_ZONE: z
      .string()
      .default('Europe/Madrid')
      .refine((value) => {
        try {
          new Intl.DateTimeFormat('en', { timeZone: value });
          return true;
        } catch {
          return false;
        }
      }),
    APP_ORIGIN: z.string().default('http://127.0.0.1:5173'),
    EMAIL_ENABLED: z.stringbool({ truthy: ['true'], falsy: ['false'] }).default(false),
    SMTP_HOST: z.string().trim().default(''),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
    SMTP_SECURE: z.stringbool({ truthy: ['true'], falsy: ['false'] }).default(false),
    SMTP_FROM: z.string().trim().default(''),
    SMTP_USER: z.string().default(''),
    SMTP_PASSWORD: z.string().default(''),
    COINMARKETCAP_API_KEY: z.string().trim().default(''),
    TRUST_PROXY: z
      .string()
      .default('')
      .transform((value): false | string[] =>
        value === '' || value === 'false' ? false : value.split(',').map((part) => part.trim()),
      )
      .refine(
        (value) =>
          value === false ||
          value.every((entry) => {
            const [address = '', prefix, extra] = entry.split('/');
            const version = isIP(address);
            return (
              extra === undefined &&
              version !== 0 &&
              (prefix === undefined ||
                (/^\d+$/.test(prefix) && Number(prefix) <= (version === 4 ? 32 : 128)))
            );
          }),
      ),
    DATABASE_URL: z.url().refine((value) => {
      try {
        const protocol = new URL(value).protocol;
        return protocol === 'postgresql:' || protocol === 'postgres:';
      } catch {
        return false;
      }
    }),
  })
  .superRefine((environment, context) => {
    if (environment.EMAIL_ENABLED) {
      if (
        !environment.SMTP_HOST ||
        !z.email().safeParse(environment.SMTP_FROM).success ||
        Boolean(environment.SMTP_USER) !== Boolean(environment.SMTP_PASSWORD)
      ) {
        context.addIssue({ code: 'custom', path: ['SMTP'], message: 'Invalid mail configuration' });
      }
    }
    try {
      const origin = new URL(environment.APP_ORIGIN);
      const canonical = origin.origin === environment.APP_ORIGIN;
      const https = origin.protocol === 'https:';
      const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
      if (
        !canonical ||
        origin.username ||
        origin.password ||
        (!https &&
          (environment.NODE_ENV === 'production' || origin.protocol !== 'http:' || !loopback))
      ) {
        context.addIssue({
          code: 'custom',
          path: ['APP_ORIGIN'],
          message: 'Invalid application origin',
        });
      }
    } catch {
      context.addIssue({
        code: 'custom',
        path: ['APP_ORIGIN'],
        message: 'Invalid application origin',
      });
    }
  });

export type Environment = z.infer<typeof schema>;

export function readEnvironment(input: NodeJS.ProcessEnv): Environment {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => issue.path.join('.')))];
    throw new Error(`Invalid environment configuration: ${fields.join(', ')}`);
  }
  return result.data;
}
