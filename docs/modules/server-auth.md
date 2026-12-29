# server-auth

Tokens, revocation, the authenticated request context, rate limiting and account emails. Code: `packages/server/src/auth/`. The user-facing contract is in [api-contracts.md](../api-contracts.md#graphql-conventions).

| File | Role |
|---|---|
| `authConfig.js` | Loads secrets and lifetimes once. In production it throws at load time if `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` or `JWT_EMAIL_SECRET` is missing, shorter than 32 characters, a development default or an example placeholder |
| `jwtUtils.js` | Signs and verifies access, refresh, invitation, verification and password-reset tokens. Each carries a `type`; a verifier refuses another type |
| `tokenPayload.js` | The claims of a login token: user id, email, family id, family role, token version |
| `redisClient.js` | Redis connection, token blacklist (`blacklist:<token>`, kept until the token would expire), refresh-token revocation. When Redis cannot be asked it throws `RedisUnavailableError`; `REVOCATION_FAIL_MODE` decides whether the request is rejected (`closed`) or accepted with a warning (`open`) |
| `authContext.js` | Builds `context.auth` for each request and holds the guards `requireAuth`, `requireFamily`, `requirePermission`, `requireFamilyAccess`, `requireSelfOrAdmin`, `requireEmailVerified` |
| `familyRole.js` | `FAMILY_ROLES`, `hasFamilyRole`, and `joinedAs` / `leftFamily` which write `familyId` and `roleInFamily` together |
| `systemAdmin.js` | A system administrator is an active user with a verified email listed in `SYSTEM_ADMIN_EMAILS`; guards the currency mutations |
| `refreshCookie.js` | Queues `Set-Cookie` for the refresh token and writes it when the operation ends; reads the cookie back |
| `rateLimiter.js` | Redis counters per scope, address and email; failing open when Redis is down |
| `emailService.js` | SMTP mail through nodemailer: verification, password reset, family invitation, join request and response, email change request and confirmation. User text is HTML-escaped and line breaks are stripped from header values |

## `context.auth`

`{ isAuthenticated, user, family, token, permissions }`. For a request without a valid token `isAuthenticated` is false, `user` and `family` are null, every permission is false and `error` says why. `permissions` is derived from the role: `canViewFamily`, `canEditFamily`, `canInviteMembers`, `canManageMembers`, `canDeleteFamily` (the table is in [api-contracts.md](../api-contracts.md#roles)). The request is also unauthenticated when the user is missing, deactivated, flagged `mustResetPassword`, or the token's `tokenVersion` differs from the user's (the session was invalidated). `family` is set only while the family is active.

## Token lifecycle

| Token | Default lifetime | Carried in |
|---|---|---|
| Access | 1 h (`JWT_ACCESS_EXPIRY`) | `Authorization: Bearer` |
| Refresh | 7 d (`JWT_REFRESH_EXPIRY`) | httpOnly cookie `refresh_token`, path `/graphql` |
| Verification | 24 h (`JWT_VERIFICATION_EXPIRY`) | link `/auth/verify-email?token=...` |
| Password reset | 1 h, single use | link `/auth/reset/<token>` |
| Invitation | 24 h (`JWT_INVITATION_EXPIRY`) | link in the invitation email |
| Email change | 1 h, signed with `JWT_EMAIL_SECRET` | link `/auth/confirm-email-change?token=...` |

`acceptFamilyInvitation(token)` spends an invitation token: the caller must be signed in, have no family, and use the invited email address (compared case-insensitively). The role in the token must be ADMIN or MEMBER. It fails with `TOKEN_EXPIRED`, `INVALID_TOKEN`, `FORBIDDEN` (another address), `ALREADY_IN_FAMILY` or `FAMILY_NOT_FOUND`; the user update is conditional on `familyId` being empty, so a concurrent second use also gets `ALREADY_IN_FAMILY`.

Sign-in and token refresh refuse a user whose email is not verified with `EMAIL_NOT_VERIFIED`, after the password check. A completed password reset marks the email verified. `scripts/backfill-email-verified.js` marks existing accounts verified (dry run by default, `--apply` writes; see [deployment.md](../deployment.md)).

## Environment

`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_EMAIL_SECRET`, `JWT_ACCESS_EXPIRY`, `JWT_REFRESH_EXPIRY`, `JWT_INVITATION_EXPIRY`, `JWT_VERIFICATION_EXPIRY`, `REVOCATION_FAIL_MODE`, `BCRYPT_ROUNDS` (default 12), `COOKIE_SECURE`, `SYSTEM_ADMIN_EMAILS`, `REDIS_URL`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `FROM_EMAIL`, `CLIENT_URL`, `APP_NAME`, and the `RATE_LIMIT_*` settings. Full list with defaults: [deployment.md](../deployment.md#environment-variables).
