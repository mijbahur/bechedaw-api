declare module 'sslcommerz-lts' {
  type SSLCommerzInitData = Record<string, string | number>;

  export default class SSLCommerzPayment {
    constructor(storeId: string, storePassword: string, live: boolean);
    init(data: SSLCommerzInitData): Promise<unknown>;
    validate(data: { val_id: string }): Promise<unknown>;
  }
}
