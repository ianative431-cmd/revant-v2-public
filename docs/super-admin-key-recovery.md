# Super Admin key recovery

## Intent
Restore access to the existing Revant Super Admin identity after its 64-character personal key is lost. Ordinary sign-in remains username plus personal key.

## Scope
- Dedicated recovery route and server action.
- A 64-character one-time token whose SHA-256 digest is configured only in Render.
- Binding to the existing Super Admin identity and database role.
- Reuse of the existing Supabase Auth password update and key-rotation pending table.
- Token consumption only after finalization, with admin and security audit records.

## Non-goals
No Google, email, TOTP, trusted-device approval, role changes, finance, storefront, or unrelated admin changes.

## Approach
The database already contains a resumable key-rotation pipeline. This feature adds a one-time token claim and a finalizer that updates the identity digest, consumes the token, and records the audit trail. The ordinary login path remains unchanged.

## Retry behavior
A pending recovery can be retried with the same token and the exact same generated key during its 20-minute window. The form retains the key after a retryable server response. After successful finalization, that token cannot be reused.
