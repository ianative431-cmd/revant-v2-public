import {
  createIpayMobilePayment,
  createIpayHostedPaymentLink,
  getIpayMobilePaymentStatus,
  getIpayHostedPaymentStatus,
  verifyIpayWebhookSecret,
  normalizeIpayPaymentStatus,
} from "./ipay-money.mjs";

function unsupportedChannel(channel) {
  const error = new Error(`Unsupported iMoney payment channel: ${String(channel)}.`);
  error.code = "unsupported_payment_channel";
  return error;
}

/**
 * Adapts the existing iMoney integration to Revant's provider-neutral contract.
 * This factory performs no enablement or database writes; callers must enforce
 * payment_providers.enabled and create the internal payment intent first.
 */
export function createIpayMoneyProviderAdapter(options = {}) {
  return Object.freeze({
    code: "ipay",

    createPayment(input = {}) {
      if (input.channel === "mobile") {
        const { channel: _channel, ...mobileInput } = input;
        return createIpayMobilePayment(mobileInput, options);
      }

      if (input.channel === "hosted") {
        const { channel: _channel, ...hostedInput } = input;
        return createIpayHostedPaymentLink(hostedInput, options);
      }

      throw unsupportedChannel(input.channel);
    },

    getPaymentStatus(input = {}) {
      if (input.channel === "mobile") {
        return getIpayMobilePaymentStatus(input.reference, options);
      }

      if (input.channel === "hosted") {
        return getIpayHostedPaymentStatus(input.reference, options);
      }

      throw unsupportedChannel(input.channel);
    },

    verifyWebhook({ receivedSecret, expectedSecret } = {}) {
      return verifyIpayWebhookSecret(receivedSecret, expectedSecret);
    },

    normalizeStatus(status) {
      return normalizeIpayPaymentStatus(status);
    },
  });
}
