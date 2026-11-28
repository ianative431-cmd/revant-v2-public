export type PaymentProviderStatus =
  | "pending"
  | "paid"
  | "failed"
  | "refunded"
  | "cancelled";

export interface PaymentProviderAdapter {
  readonly code: string;
  createPayment(input: Record<string, unknown>): Promise<unknown>;
  getPaymentStatus(input: {
    channel: string;
    reference: string;
  }): Promise<unknown>;
  verifyWebhook(input: {
    receivedSecret: string | null;
    expectedSecret: string | null;
  }): boolean;
  normalizeStatus(status: string): PaymentProviderStatus;
}

export class PaymentProviderRegistryError extends Error {
  code: string;
}

export interface PaymentProviderRegistry {
  get(providerCode: string): PaymentProviderAdapter;
  has(providerCode: string): boolean;
  list(): readonly string[];
}

export function createPaymentProviderRegistry(
  adapters?: PaymentProviderAdapter[],
): PaymentProviderRegistry;
