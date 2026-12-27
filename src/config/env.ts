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
  PORT: port,
};