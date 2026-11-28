export type IpayMoneyAdapterOptions = {
  config?: {
    environment: "sandbox" | "live";
    secretKey: string;
  };
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
};

export type IpayMoneyPaymentChannel = "mobile" | "hosted";

export type IpayMoneyProviderPaymentInput =
  | ({
      channel: "mobile";
    } & {
      amount: number;
      country?: "NE";
      currency?: "XOF";
      msisdn: string;
      transactionId: string;
      customerName: string;
    })
  | ({
      channel: "hosted";
    } & {
      amount: number;
      title: string;
      description: string;
      successUrl: string;
      failureUrl: string;
    });

export function createIpayMoneyProviderAdapter(
  options?: IpayMoneyAdapterOptions,
): {
  readonly code: "ipay";
  createPayment(
    input: IpayMoneyProviderPaymentInput,
  ): Promise<Record<string, unknown>>;
  getPaymentStatus(input: {
    channel: IpayMoneyPaymentChannel;
    reference: string;
  }): Promise<Record<string, unknown>>;
  verifyWebhook(input: {
    receivedSecret: string | null;
    expectedSecret: string | null;
  }): boolean;
  normalizeStatus(
    status: string,
  ): "pending" | "paid" | "failed" | "refunded" | "cancelled";
};
