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


## Stage 2 — staged authorization migration (NOT deployed)
The server now verifies a Firebase token and account before accepting municipal status/delete actions, profile writes, municipal AI access, or notification requests. Privilege comes from the verified role custom claim, never an email substring, request body or local cache. The UI removes fake login/signup/session fallback and reads claims from real Firebase sessions. Existing privileged accounts must have their verified email and custom claims provisioned by an authorized operator; a user cannot self-assign roles.

`firestore.stage2.rules` is a **candidate** ruleset, deliberately not the active `firestore.rules`. It restricts profile writes, reports, teams and notifications; unknown collections default to deny. Do NOT deploy it unchanged before migration: existing all-reports and all-notifications subscriptions need scoped queries, field-team assignments need explicit ownership mapping, and client-generated notifications/rewards need trusted backend functions. Public report REST endpoints and other data paths still need authorization/privacy review. Shared notifications need per-user read receipts. Server Firestore uses a client SDK; migrate server data access to trusted Admin SDK/service identity before claiming consistency. Run Firebase Emulator rule tests and real sign-in/role acceptance tests before production release. No production accounts or custom claims were modified.

Use Firebase custom claims documentation: https://firebase.google.com/docs/auth/admin/custom-claims. CI tests use mocked Identity Toolkit responses; they are not live provider or rules-emulator tests.
