import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  API_PREFIX: z
    .string()
    .trim()
    .default('/api/v1')
    .transform((val) =>
      val.startsWith('/') ? val.replace(/\/+$/, '') : `/${val.replace(/\/+$/, '')}`,
    ),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  CLIENT_URL: z.string().trim().url('CLIENT_URL must be a valid URL'),
  MONGODB_URI: z.string().trim().min(1, 'MONGODB_URI is required'),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),

  // JWT EdDSA (Ed25519)
  JWT_ISSUER: z.string().trim().min(1).default('slicecraft-api'),
  JWT_AUDIENCE: z.string().trim().min(1).default('slicecraft-web'),
  JWT_PRIVATE_KEY: z.string().optional(),
  JWT_PUBLIC_KEY: z.string().optional(),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(600).default(600), // Max 10 min

  // Refresh & Session policy
  REFRESH_IDLE_TTL_DAYS: z.coerce.number().int().min(1).max(14).default(7),
  REFRESH_ABSOLUTE_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(14),

  // Cookie settings
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_DOMAIN: z.string().trim().optional(),

  // Email HTTPS API (optional in dev/test; never invent secrets)
  EMAIL_API_PROVIDER: z.enum(['none', 'resend', 'brevo']).default('none'),
  EMAIL_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),

  // Razorpay TEST ONLY (never use rzp_live_ credentials)
  RAZORPAY_KEY_ID: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val === '' ? undefined : val))
    .refine((val) => val === undefined || val.startsWith('rzp_test_'), {
      message: 'RAZORPAY_KEY_ID must use TEST mode (rzp_test_*) and never LIVE mode',
    }),
  RAZORPAY_KEY_SECRET: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
  RAZORPAY_WEBHOOK_SECRET: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val === '' ? undefined : val)),
});

export type AppConfig = z.infer<typeof envSchema>;

export function parseEnv(rawEnv: Record<string, string | undefined> = process.env): AppConfig {
  const normalized = { ...rawEnv };
  if (normalized.NODE_ENV === 'test' && !normalized.MONGODB_URI) {
    normalized.MONGODB_URI = 'mongodb://127.0.0.1:27017/slicecraft_test';
  }
  if (normalized.NODE_ENV === 'test' && !normalized.CLIENT_URL) {
    normalized.CLIENT_URL = 'http://localhost:5173';
  }

  const parsed = envSchema.safeParse(normalized);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  if (parsed.data.NODE_ENV === 'production') {
    if (
      !parsed.data.MONGODB_URI.startsWith('mongodb://') &&
      !parsed.data.MONGODB_URI.startsWith('mongodb+srv://')
    ) {
      throw new Error(
        'Invalid environment configuration: MONGODB_URI must use mongodb:// or mongodb+srv://',
      );
    }
    if (!parsed.data.JWT_PRIVATE_KEY || !parsed.data.JWT_PUBLIC_KEY) {
      throw new Error(
        'Invalid environment configuration: JWT_PRIVATE_KEY and JWT_PUBLIC_KEY are required in production',
      );
    }
  }

  return parsed.data;
}

let cachedConfig: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (!cachedConfig) {
    cachedConfig = parseEnv();
  }
  return cachedConfig;
}
