import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const here = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(here, '../..');
dotenv.config({ path: path.join(rootDir, '.env'), quiet: true });

const env = process.env;
const required = (name) => {
  const value = env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};
const optional = (name, fallback = '') => env[name]?.trim() || fallback;

const port = Number(optional('PORT', '3000'));
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid port number');

const hasAdminEmail = Boolean(optional('ADMIN_EMAIL'));
const hasAdminPassword = Boolean(optional('ADMIN_PASSWORD'));
if (hasAdminEmail !== hasAdminPassword) throw new Error('Set both ADMIN_EMAIL and ADMIN_PASSWORD, or neither');

const demoEmail = optional('DEMO_EMAIL');
const demoPassword = optional('DEMO_PASSWORD');

export const config = {
  port,
  nodeEnv: optional('NODE_ENV', 'development'),
  isProd: optional('NODE_ENV', 'development') === 'production',
  jwtSecret: required('JWT_SECRET'),
  mongoUri: required('MONGODB_URI'),
  admin: hasAdminEmail ? { email: optional('ADMIN_EMAIL').toLowerCase(), password: optional('ADMIN_PASSWORD') } : null,
  groq: {
    apiKey: optional('GROQ_API_KEY'),
    model: optional('GROQ_MODEL', 'openai/gpt-oss-20b'),
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
  },
  demoLogin: optional('DEMO_LOGIN', 'false') === 'true' && demoEmail && demoPassword
    ? { email: demoEmail.toLowerCase(), password: demoPassword }
    : null,
};
