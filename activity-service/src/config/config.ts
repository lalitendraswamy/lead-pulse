import { z } from 'zod';
import { baseEnvShape, loadEnv, mongoEnvShape } from '../common';

const shape = {
  ...baseEnvShape,
  ...mongoEnvShape,
  LEAD_SERVICE_URL: z.string().url(),
};

export type ActivityConfig = ReturnType<typeof loadActivityConfig>;

export function loadActivityConfig(env: NodeJS.ProcessEnv = process.env) {
  return loadEnv(shape, env);
}
