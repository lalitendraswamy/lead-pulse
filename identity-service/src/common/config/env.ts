import { z, ZodRawShape } from 'zod';

/** Settings every backend service needs. Each service extends this with its own keys. */
export const baseEnvShape = {
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535),
  HOST: z.string().default('127.0.0.1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  INTERNAL_JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  // Optional: an empty value in .env means "not set" (traces are then not exported).
  OTEL_EXPORTER_OTLP_ENDPOINT: z.preprocess(
    (v) => (v === '' ? undefined : v),
    z.string().url().optional(),
  ),
};

export const mongoEnvShape = {
  MONGO_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'must be a mongodb:// or mongodb+srv:// connection string'),
  MONGO_DB_NAME: z.string().min(1).default('leadpulse'),
};

/** Decodes a base64-encoded PEM key (keys are stored base64 so they fit on one .env line). */
export const pemFromBase64 = z
  .string()
  .min(1)
  .transform((value, ctx) => {
    const pem = Buffer.from(value, 'base64').toString('utf8');
    if (!pem.includes('-----BEGIN')) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'must be a base64-encoded PEM key' });
      return z.NEVER;
    }
    return pem;
  });

/**
 * Validates `process.env` at startup. A missing or malformed value stops the service immediately
 * with a message naming every bad key, instead of failing later in a request.
 */
export function loadEnv<T extends ZodRawShape>(
  shape: T,
  source: NodeJS.ProcessEnv = process.env,
): z.infer<z.ZodObject<T>> {
  const result = z.object(shape).safeParse(source);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(
      `Invalid configuration. Check this service's .env file (see .env.example):\n${lines.join('\n')}`,
    );
  }
  return result.data;
}

export const CONFIG = Symbol('CONFIG');
