# UrbanPulse security remediation — stage 1

This branch removes embedded development seed credentials from both server entry points and requires Firebase account lookup plus matching UID for the server avatar upload fallback. Image uploads are limited to JPEG/PNG/WebP with matching basic signatures and canonical base64, up to 5 MiB. The image signature check is not full image decoding or malware scanning. The client attaches the current user's ID token. No new secret is shipped to the browser.

## Operator actions
- Rotate or revoke the previously committed seed account credentials if active; Git history still contains the old values.
- Optional development seeding requires ENABLE_DEV_SEEDS=true, NODE_ENV=development, DEV_SEED_EMAIL and DEV_SEED_PASSWORD. Never use production credentials.
- Verify actual Firebase login and avatar upload against a test account.

## Remaining critical work (not fixed by this patch)
- Firestore rules allow anonymous writes in several collections; user profiles allow role escalation. Migrate to verified custom claims, explicit resource ownership and tested Firestore rules before deploying them.
- Municipal report mutations trust request body roles; notifications accept client email/role. Replace these with server-verified identity and update all clients.
- Audit public report and avatar privacy, Firebase Storage rules, AI rate limits, fallback data and production deployment.
- Do not represent emergency workflows as live emergency dispatch until verified.

Run node --test tests/avatar-security.test.mjs, npm run lint, npm run build. Unit tests mock the Firebase provider; real account integration remains unverified.
