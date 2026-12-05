# REVANT NEXUS — Commerce Intelligence Engine

Phase 1: deterministic ranking primitives, consent checks, event allowlist and mathematical regression tests. No live telemetry or external tracking is enabled by this commit.

## Data boundaries
- Public marketplace and marketing pages may submit a narrowly validated event only after explicit analytics consent. Personalization requires separate consent. Renew the current consent notice before collection because its existing text covers display preferences and anonymous audience measurement.
- No passwords, messages, payment credentials, free-form input, raw search strings, IP addresses or fingerprinting in behavioral events. No cross-site identity stitching by default. Never infer sensitive attributes. Provide withdrawal, retention limits and deletion procedures.
- Confirm purchases solely from trusted order/payment records, never browser claims. Rate-limit and deduplicate ingestion; separate test data from production.
- Super Admin reads aggregated metrics through server-side permissions on the private deployment. Public ingestion cannot call administrative endpoints. No shared privileged tokens, public admin links or shared sensitive caches.
- Marketing landing pages may link to products and use consented campaign attribution, without granting admin sessions. Ad spend and publishing require approval and explicit account connections.

## Scoring
Normalized score = 0.30 interest + 0.25 posterior conversion + 0.15 quality + 0.15 trend + 0.10 availability + 0.05 novelty.
Posterior conversion = (purchases + 1)/(exposures + 20), a Beta(1,19) initial prior with mean 5%; this is a provisional assumption, not measured Revant performance. Use consistent unique exposure and conversion definitions, calibrated cohorts, minimum sample sizes and monitored experiments. Stable ordering, stock and active status are mandatory. Optimize for confirmed sales, returns, trust and satisfaction; no deceptive urgency or hidden costs.

## Rollout
1. Verify current consent and legal disclosures, retention policy, event schema and RLS.
2. Add bounded first-party event ingestion, aggregates and a privacy preferences path in installed apps; no activation until verified.
3. Build private Super Admin analytics and campaign workspace; use aggregate metrics, clear data freshness and audit logs.
4. Introduce ranking in a controlled experiment, with a non-personalized baseline and kill switch. Never pre-execute purchase or payment actions.
5. Add lightweight landing-page templates and publishing controls. Connect Amplitude and advertising accounts only when configured.
6. Measure INP, error rates, conversion, refund rates, and incremental lift against randomized holdout. Roll back when safeguards regress.

No production impact or sales uplift is claimed from this foundation alone.
