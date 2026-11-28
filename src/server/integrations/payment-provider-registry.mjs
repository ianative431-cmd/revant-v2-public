const PROVIDER_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}$/;

export class PaymentProviderRegistryError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "PaymentProviderRegistryError";
    this.code = code;
  }
}

function normalizeProviderCode(value) {
  if (typeof value !== "string") {
    throw new PaymentProviderRegistryError(
      "Payment provider code must be a string.",
      "invalid_provider_code",
    );
  }

  const code = value.trim().toLowerCase();
  if (!PROVIDER_CODE_PATTERN.test(code)) {
    throw new PaymentProviderRegistryError(
      "Payment provider code has an invalid format.",
      "invalid_provider_code",
    );
  }

  return code;
}

function isValidAdapter(adapter) {
  return (
    adapter !== null &&
    typeof adapter === "object" &&
    typeof adapter.createPayment === "function" &&
    typeof adapter.getPaymentStatus === "function" &&
    typeof adapter.verifyWebhook === "function" &&
    typeof adapter.normalizeStatus === "function"
  );
}

/**
 * Creates an immutable lookup registry for server-side payment adapters.
 * Provider credentials and enablement remain outside this registry.
 */
export function createPaymentProviderRegistry(adapters = []) {
  if (!Array.isArray(adapters)) {
    throw new PaymentProviderRegistryError(
      "Payment providers must be supplied as an array.",
      "invalid_provider_list",
    );
  }

  const providers = new Map();

  for (const adapter of adapters) {
    if (!isValidAdapter(adapter)) {
      throw new PaymentProviderRegistryError(
        "Payment provider adapter is missing required operations.",
        "invalid_provider_adapter",
      );
    }

    const code = normalizeProviderCode(adapter.code);
    if (providers.has(code)) {
      throw new PaymentProviderRegistryError(
        `Payment provider "${code}" is registered more than once.`,
        "duplicate_provider",
      );
    }

    providers.set(code, adapter);
  }

  return Object.freeze({
    get(providerCode) {
      const code = normalizeProviderCode(providerCode);
      const provider = providers.get(code);
      if (!provider) {
        throw new PaymentProviderRegistryError(
          `Payment provider "${code}" is not supported.`,
          "provider_not_supported",
        );
      }
      return provider;
    },

    has(providerCode) {
      try {
        return providers.has(normalizeProviderCode(providerCode));
      } catch {
        return false;
      }
    },

    list() {
      return Object.freeze([...providers.keys()].sort());
    },
  });
}
