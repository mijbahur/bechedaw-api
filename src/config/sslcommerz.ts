// @ts-ignore sslcommerz-lts ships without type declarations
import SSLCommerzPayment from 'sslcommerz-lts';
import { env } from './env.ts';

export function isSslCommerzConfigured(): boolean {
  return Boolean(env.SSLCOMMERZ_STORE_ID && env.SSLCOMMERZ_STORE_PASSWORD);
}

export function createSslCommerzClient() {
  return new SSLCommerzPayment(
    env.SSLCOMMERZ_STORE_ID,
    env.SSLCOMMERZ_STORE_PASSWORD,
    env.SSLCOMMERZ_STORE_IS_LIVE,
  );
}
