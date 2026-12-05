# REVANT SIGNAL

Use the existing notification inbox, realtime subscriptions and campaign studio. Promotional inbox messages require explicit opt-in; device delivery separately requires channel preferences and permission. Administrative routes must never be linked from public campaigns.

## Next stages
- Durable outbox with unique (event, recipient, channel) idempotency key; atomic enqueue, bounded worker concurrency, exponential backoff with jitter and dead-letter queue.
- Priority classes: security and transaction first; seller and support next; promotions last. Commercial quiet hours and frequency caps; do not suppress security notices.
- Native Android FCM registration and transport, iOS APNs transport, and existing Web Push; validate devices and revoke invalid tokens. Keep delivery status distinct from inbox creation.
- Super Admin campaign draft, approved audience preview, scheduled dispatch, cancellation, delivery/open metrics and audit. Opens tracked only with applicable consent.
- No automatic promotion dispatch until opt-in enforcement, frequency limits, retry deduplication and test delivery are verified. Never use private conversation or payment credentials for targeting.
- Preserve existing UI and notification preferences; no new global bell on marketplace screens.
