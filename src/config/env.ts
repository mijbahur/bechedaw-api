import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

const port = Number(process.env.PORT ?? 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid port number.');
}

const sslCommerzIsLive = process.env.SSLCOMMERZ_STORE_IS_LIVE?.trim() ?? 'false';
if (sslCommerzIsLive !== 'true' && sslCommerzIsLive !== 'false') {
  throw new Error('SSLCOMMERZ_STORE_IS_LIVE must be true or false.');
}

function optionalUrl(name: string): string {
  const value = process.env[name]?.trim() ?? '';
  if (!value) {
    return '';
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid URL.`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${name} must use HTTP or HTTPS.`);
  }
  return parsed.origin;
}

export const env = {
  MONGODB_URI: required('MONGODB_URI'),
  BETTER_AUTH_SECRET: required('BETTER_AUTH_SECRET'),
  BETTER_AUTH_URL: required('BETTER_AUTH_URL'),
  GOOGLE_CLIENT_ID: required('GOOGLE_CLIENT_ID'),
  GOOGLE_CLIENT_SECRET: required('GOOGLE_CLIENT_SECRET'),
  CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? '',
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY?.trim() ?? '',
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET?.trim() ?? '',
  CLOUDINARY_FOLDER: process.env.CLOUDINARY_FOLDER?.trim() || 'bechedaw',
  SSLCOMMERZ_STORE_ID: process.env.SSLCOMMERZ_STORE_ID?.trim() ?? '',
  SSLCOMMERZ_STORE_PASSWORD: process.env.SSLCOMMERZ_STORE_PASSWORD?.trim() ?? '',
  SSLCOMMERZ_STORE_IS_LIVE: sslCommerzIsLive === 'true',
  PUBLIC_API_URL: optionalUrl('PUBLIC_API_URL'),
  WEB_URL: optionalUrl('WEB_URL'),
  PORT: port,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY?.trim() ?? '',
  GEMINI_AI_MODEL: process.env.GEMINI_AI_MODEL?.trim() ?? '',
};