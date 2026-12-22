import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
});

export function loadConfig(env = process.env) {
  return envSchema.parse(env);
}
