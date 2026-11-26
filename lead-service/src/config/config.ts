import { z } from 'zod';
import { baseEnvShape, loadEnv, mongoEnvShape } from '../common';

const shape = {
  ...baseEnvShape,
  ...mongoEnvShape,
  IDENTITY_SERVICE_URL: z.string().url(),
  ACTIVITY_SERVICE_URL: z.string().url(),
  /** 0 disables the dispatcher (used by integration tests that drive it by hand). */
  OUTBOX_POLL_MS: z.coerce.number().int().min(0).max(60000).default(2000),
  OUTBOX_BATCH_SIZE: z.coerce.number().int().min(1).max(500).default(20),
};

export type LeadConfig = ReturnType<typeof loadLeadConfig>;

export function loadLeadConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv(shape, env);
}
