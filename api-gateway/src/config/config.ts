import { z } from 'zod';
import { baseEnvShape, loadEnv, pemFromBase64 } from '../common';

const shape = {
  ...baseEnvShape,
  JWT_PUBLIC_KEY_B64: pemFromBase64,
  CORS_ORIGIN: z
    .string()
    .min(1)
    .transform((v) =>
      v
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    ),
  IDENTITY_SERVICE_URL: z.string().url(),
  LEAD_SERVICE_URL: z.string().url(),
  ACTIVITY_SERVICE_URL: z.string().url(),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(100),
  LOGIN_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(5),
  SIGNUP_LIMIT_PER_HOUR: z.coerce.number().int().min(1).default(20),
};

export type GatewayConfig = ReturnType<typeof loadGatewayConfig>;

export function loadGatewayConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv(shape, env);
}
