import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().url().optional(),
  JWT_SECRET: z.string().min(32).optional(),
  CLIENT_ORIGINS: z.string().optional(),
});

export function loadConfig(env = process.env) {
  const parsed = envSchema.parse(env);
  return {
    ...parsed,
    CLIENT_ORIGINS: (parsed.CLIENT_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean),
  };
}
