declare module 'sslcommerz-lts' {
  export default class SSLCommerzPayment {
    constructor(storeId: string, storePassword: string, live?: boolean);
    init(data: object, url?: string | false, method?: string): Promise<unknown>;
    validate(data: { val_id: string }, url?: string | false, method?: string): Promise<unknown>;
  }
}
