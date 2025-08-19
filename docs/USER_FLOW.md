# Stride user flow

This is the account flow as built. Stride is an organization product (employees, managers and HR work inside one organization), so the flow is organization-first: signing up creates a new organization and its owner.

## Routes

| Area | Routes |
|---|---|
| Public (static, `public/landing`) | `/` landing, `/explore`, `/pricing` (Free, Team, Business), `/about`, `/contact`, `/docs`. Every page has Sign up and Log in. Plan buttons go to `/signup?plan=team` etc. |
| Auth | `/signup`, `/login`, `/forgot-password`, `/reset-password?token=`, `/verify-email?token=`, `/verify-otp`, `/accept-invite?token=` |
| Onboarding | `/onboarding` (4 steps) |
| App (signed in) | `/dashboard`, `/goals`, `/evidence`, `/coaching`, `/reviews`, `/development-plans`, `/career-growth`, `/role-frameworks`, `/governance`, `/privacy` (all existing), plus `/notifications`, `/messages`, `/profile`, `/settings`, `/security`, `/help`, and for admins `/team`, `/billing` |
| Dev | `/dev/mail` development mailbox (hidden in production) |

Route groups: `(auth)` (redirects signed-in users on), `(onboarding)`, `(app)` (gate: login, then onboarding). `[...rest]` sends unknown addresses to the dashboard or login. `src/middleware.ts` does the cheap cookie check, the `x-pathname` header and the same-origin check on state-changing API calls.

## Flow

1. **Entry** on the landing page, then Explore, Pricing, About, Contact, Docs.
2. **Sign up** (name optional, organization name, work email, password 8+). It creates a new organization, makes you its owner (`ORG_ADMIN`, who has everything HR has) and logs you in. A pricing plan choice shows as a banner and is applied (simulated charge and card). A verification email is sent and does not block you.
3. **Log in** with email and password. Deactivated accounts get "Reactivate and log in". You return to the page you first tried to open, otherwise the dashboard, or onboarding if unfinished.
4. **Email verification** by emailed link (needed for API keys and emailed codes); banner with Resend in the app.
5. **Two-factor** (optional, turned on in Security, never a signup step): authenticator app (own RFC 6238 implementation), emailed 6-digit code, or a single-use recovery code.
6. **Password recovery**: email, single-use hour-long link, new password, all sessions revoked.
7. **Onboarding** (forced until finished): profile (name, title, department), preferences (theme, language, email notifications), initial configuration (organization name, review cadence, time zone, governed-AI switch; admins edit, others review), launch checklist (verify email, first goal, first evidence, feedback, invite a teammate or read your role framework, create an API key). The checklist ticks itself from real data and also appears on the dashboard.
8. **Dashboard**: the existing view plus quick actions, the Get started checklist and plan usage.
9. **Team** (admins): invite people by email with a role (employee, manager, reviewer, HR admin, org admin). They accept at `/accept-invite`, set a password and join that organization with that role (their email counts as verified). Admins change roles; the last admin cannot be demoted.
10. **Account**: Settings (name, language, time zone, theme, notifications, organization), Profile (details and activity history), Security (2FA, change password, sessions with revoke, API keys), Billing (admin), Help (searchable articles), Messages (support threads: new, reply, close, reopen), Notifications (mark all read).
11. **Lifecycle**: Logout revokes the server-side session. Deactivation (password) signs out everywhere, stops API keys, keeps data. Deletion (password) permanently removes the account and everything it owns; the only member also deletes the organization; the last admin of an organization with other people must hand over first.

## Rules

- Logged-out user on a protected page goes to login and returns there afterwards.
- Unfinished onboarding redirects every app page to `/onboarding`.
- A signed-in user opening login, signup or the recovery pages goes to the dashboard (or onboarding).
- Unknown addresses go to the dashboard (signed in) or login. Unknown `/api` paths stay 404.
- API keys and emailed codes need a verified email.
- Deactivate, delete, disable 2FA, change password and regenerate recovery codes need the password.
- Roles stay per organization: employee, manager, reviewer, HR admin, org admin. Every query is scoped by `organizationId` and the existing `canAccessEmployeeData` rules still apply.

## Security design

- Passwords: scrypt with a random salt (`src/lib/auth/password.ts`). Login does equal work for unknown emails; the same message is returned for a wrong password and an unknown email; forgot-password always answers the same.
- Sessions: opaque random token in an httpOnly, SameSite=Lax cookie (`stride_session`, Secure in production); only its peppered hash is stored (`auth_sessions`), so sessions are revocable and listable. No silent default user exists any more: no cookie, no session.
- Email tokens, OTP codes, invitation tokens, API keys and recovery codes are stored as peppered SHA-256 hashes. The TOTP secret is AES-256-GCM encrypted. Pepper and key derive from `SESSION_SECRET` (required in production).
- CSRF: SameSite=Lax cookies plus a same-origin check in the middleware on every non-GET `/api` call (Bearer calls are exempt).
- Rate limits (login per IP and per email, signup, forgot/reset, 2FA, resend, invite, support, password confirmations) are **in process memory**: fine for one instance, not shared across serverless instances. Swap `src/lib/rate-limit.ts` for a shared store (for example Redis) when scaling out.
- API keys (`sk_...`) are sent as `Authorization: Bearer`, act as their owner on data endpoints, and are refused on account and security endpoints.

## Demo mode (the old persona switcher)

The seeded organization (`org-acme-cloud`) is flagged `isDemo`. Its people (Elena, Marcus, Sarah, David, Amara, Jordan) have no password; they can only be entered through demo mode.

- **Where**: a clearly labelled "Demo mode / Sample data" panel on `/login`, the amber banner and DEMO badge inside the app, and the persona list in the account menu and Settings.
- **When it is on**: outside production by default; in production only with `DEMO_LOGIN=on`. `DEMO_LOGIN=off` turns it off everywhere. When off, `/api/v1/auth/demo-login` and `switch-persona` return 403 and no panel is shown.
- **Limits**: demo people cannot change profile, password, 2FA, API keys, plans, cards, roles or invitations, or deactivate/delete (shared sample data). Plan limits do not apply to the demo organization. A real account can never switch to a persona; persona switching only works from inside the demo organization.
- `npm run db:seed` now only resets the demo organization. Organizations created through signup are never touched. If the deployed demo organization predates the `isDemo` column, demo login or the personas call sets the flag on `org-acme-cloud` automatically.

## Plans (simulated billing)

Plans belong to the organization and are usage limits only; every module is on every plan.

| Plan | Price (simulated) | People | Governed AI runs / month | API keys |
|---|---|---|---|---|
| Free | $0 | 5 | 20 | 1 |
| Team | $12 | 50 | 300 | 5 |
| Business | $30 | unlimited | unlimited | 25 |

Pending invitations count toward people. AI runs are enforced in `AIAnalysisService.executeTask` together with the organization's AI on/off switch. Upgrades need a card (the signup flow adds a simulated `4242` one) and create a `SIM-` invoice; downgrades are blocked while usage is above the new limit; cancel and resume work at period end. Only the last four digits of a card are stored. No payment provider is called.

## Schema changes (additive)

New columns on `users` (password hash, verification, onboarding, 2FA, preferences), `organizations` (plan, isDemo, review cadence, AI switch, time zone), a new `SYSTEM` notification type, and new tables `auth_sessions`, `auth_tokens`, `recovery_codes`, `api_keys`, `activity_events`, `invitations`, `subscriptions`, `payment_cards`, `invoices`, `support_threads`, `support_messages`, `dev_emails`. Nothing is dropped or rewritten; existing rows stay valid. The repo uses `prisma db push`; the equivalent SQL is in `prisma/account_flow.sql` for review (do not run it on a database you manage with `db push`).

## Deviations from the reference flow

- **Self-serve signup creates an organization** (owner decision) and invitations bring the rest in; an email can belong to one organization only.
- **Product naming**: projects become goals, development plans and reviews; "Products/add-ons" are the governed-AI switch; Explore is the role-framework library (public page is static marketing).
- **No Files section** (evidence is text records, not uploads) and **no separate Analytics page** (Audit and Governance covers it).
- **OAuth is not implemented** (no provider configured). `/api/v1/auth/providers` returns an empty list and the login page shows no Google or GitHub buttons.
- **No real email**: mails are logged to the console and, outside production (or with `MAIL_DEV_OUTBOX=1`), stored for `/dev/mail`. In production with no provider nothing is stored, so verification and reset links are only in the server log until a mail provider is added in `src/lib/mail.ts`.
- **Privacy page** keeps its formal correction and deletion request workflow; permanent self-service deletion with password is in Settings. New organizations start empty (no role frameworks), so admins create them in Role Frameworks.
- **Contact page** stays a mailto link, as in the reference.

## Run and test locally

```bash
cp .env.example .env            # set DATABASE_URL to a LOCAL database and SESSION_SECRET
npm install
npm run db:push && npm run db:seed
npm run dev                     # http://localhost:3000, mails at /dev/mail

# tests (use a throwaway local database; never a shared or production one)
createdb stride_flow_scratch
export DATABASE_URL=postgresql://localhost:5432/stride_flow_scratch
export TEST_DATABASE_URL=$DATABASE_URL
npx prisma db push && npm run db:seed
npm test                        # unit + integration (account-flow tests refuse non-local databases)
npx tsc --noEmit && npm run lint && npm run build
```

New tests: `tests/unit/account-rules.test.ts` (password rules, plans, middleware redirect and CSRF rules, demo-mode switch), `tests/unit/totp.test.ts` (RFC 6238 vectors), `tests/integration/account-flow.test.ts` (signup creates an owner and organization, verification, no enumeration, rate limits, recovery, sessions, 2FA with recovery codes, API keys, onboarding, invitations and per-organization roles, organization isolation, billing and plan limits, deactivate and delete, support, notifications, and demo mode rules). Existing tests are unchanged and pass. There is no browser e2e suite in this repo; the page redirect rules were checked by hand against a production build.
