import { z } from 'zod';
import { baseEnvShape, loadEnv, mongoEnvShape, pemFromBase64 } from '../common';

const shape = {
  ...baseEnvShape,
  ...mongoEnvShape,
  JWT_PRIVATE_KEY_B64: pemFromBase64,
  JWT_PUBLIC_KEY_B64: pemFromBase64,
  ALLOWED_EMAIL_DOMAINS: z
    .string()
    .min(1)
    .transform((v) =>
      v
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean),
    ),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  SEED_MANAGER_NAME: z.string().min(2).max(80).default('Lead Pulse Manager'),
  SEED_MANAGER_EMAIL: z.string().email(),
  SEED_MANAGER_PASSWORD: z
    .string()
    .optional()
    .transform((v) => (v ? v : undefined))
    .refine((v) => !v || (v.length >= 8 && /[A-Za-z]/.test(v) && /\d/.test(v)), {
      message: 'must be at least 8 characters with a letter and a digit',
    }),
};

export type IdentityConfig = ReturnType<typeof loadIdentityConfig>;

export function loadIdentityConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv(shape, env);
}
