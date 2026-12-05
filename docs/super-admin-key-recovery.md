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
A pending recovery can be retried with the same token and the exact same generated key during its 20-minute window, measured by PostgreSQL. The form retains the key after a retryable server response. After successful finalization, that token cannot be reused.

## Issue the next token

1. In a private local terminal, generate 32 random bytes as hexadecimal with `openssl rand -hex 32`. Keep the resulting 64-character token in the Super Admin's password manager.
2. Calculate the SHA-256 of the 64 characters exactly as generated, with no trailing newline. Pass the token to `openssl dgst -sha256` via standard input using `printf '%s'`. Keep both values out of GitHub, chat and logs.
3. In the Render environment for `revant-super-admin-private`, set `REVANT_SUPER_ADMIN_KEY_RECOVERY_TOKEN_SHA256` to the 64 hexadecimal characters of the digest alone and deploy that service.
4. Check the service's startup logs. `unconsumed-token` confirms the configured digest has no completed claim. `consumed-token` calls for a different token. `missing-digest`, `invalid-digest` and `check-unavailable` identify configuration or database problems without printing credentials.
5. Enter the original token at `/revant-maitre/reinitialiser-cle`, choose and save the new personal key, and sign in at `/revant-maitre` after recovery. Use the normal account protections for any privileged operation.
