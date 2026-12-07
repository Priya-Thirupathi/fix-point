# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# FixPoint — Repair Booking (ROVE Full-Stack Take-Home)

This file is the full brief for this project. Read it before writing code.

- **Candidate:** Priyadharshini · **Role:** Full Stack Engineer at ROVE
- **Due:** Tuesday, 8 December 2026. ROVE's portal estimates **3–4 hours** of work, so when time is short, protect the invariant, the core journey and its error states before adding extras.
- **Submit to:** careers@rovedashcam.com, with the subject `Assignment Submission - Priyadharshini - Full Stack Engineer`, as a link to the repo (GitHub, GitLab, Google Drive or Dropbox; the link can be replaced until 8 Dec)
- **UI designs (source of truth for the look):** https://claude.ai/artifact/8VkDWwWWCDjkdbDsPskQLh

**Reference files in the repo root** (local only: `.gitignore` keeps all three out of the repository):
- `Fullstack New Assignmnet.pdf`: ROVE's original assignment text. This brief is derived from it; if the two ever disagree, the PDF wins.
- `ROVE Internal System.pdf`: the same assignment as shown on ROVE's portal, plus the submission instructions.
- `Repair Booking UI.html`: a saved copy of the designs. It's a compressed bundle, so grepping it for copy finds nothing. Open it in a browser, or read the artifact link above with the claude-artifacts `read_artifact` tool.

The repair shop "FixPoint" is fictional. Use made-up contact details only (for example `asha@example.com`). Don't use ROVE's logo or assets.

---

## 1. What we're building

A small repair-booking app that makes a confusing booking journey clear and trustworthy. The fictional shop's current form explains nothing about its services, asks for contact details before showing availability, gives vague confirmations, and sometimes promises the last slot to two people.

**Customer journey (all of it must work):**
1. Understand and choose between 2 services, with price and duration shown clearly.
2. See available appointments **before** entering any personal details.
3. Book with a **name and email** only, then see an unambiguous confirmation and the next step.
4. Reload or reopen a **private booking link** and see the saved booking.
5. **Cancel** the booking, see its updated status, and have the slot released for others.

**How it's graded:** Visual excellence and delight 25% · Customer UX 20% · Backend and data integrity 20% · Critical thinking 15% · Code and architecture 10% · Testing 10%.
→ UI polish counts for nearly half the grade. Give the error, loading and empty states the same care as the happy path.

---

## 2. Business rules — never change these

| Rule | Implementation |
|---|---|
| Services: **Phone diagnosis ₹299 / 30 min**, **Laptop diagnosis ₹499 / 30 min**. These are fixed diagnosis fees, not repair quotes. | Seeded in the `Service` table. Prices stored in paise (29900, 49900). |
| **One technician.** Each 30-minute slot holds exactly one booking, across both services. | Slots don't belong to a service. One confirmed booking per slot (DB constraint). |
| Seed **6 non-overlapping slots across the next 3 days** on first setup. | Seed script, times relative to "now" in Asia/Kolkata (§5). |
| Store real timestamps and **display them in Asia/Kolkata**. | `timestamptz` in UTC; format with `Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata' })`. |
| Only a **future, available** slot can be booked. | Checked on the server inside the transaction. |
| A future confirmed booking can be **cancelled immediately, with no fee**. | `POST /api/bookings/:token/cancel`. |
| **The server decides price, duration and availability.** Client-sent values are ignored. | Zod schema accepts only `serviceId, slotId, name, email, idempotencyKey`. Unknown keys are stripped. Price is copied from `Service` on the server. |
| If two people book the last slot at the same moment, **exactly one succeeds**. The other gets a useful recovery path **without losing what they typed**. | Partial unique index + `409 SLOT_TAKEN` with alternative slots (§6). |
| A retried or double-clicked submission must **not create duplicates**. Document the retry semantics. | Idempotency key (§6). |
| Access through a **server-generated, unguessable private link**. An incrementing ID must not grant access. | 32-byte HMAC token from a server secret; only its SHA-256 hash is stored (§6). |
| No payment collected. No accounts. | UI copy says "No payment now". Never say "pay online". |

**Out of scope (don't build):** payments, email/SMS, admin panel, live chat, reviews, maps, multiple technicians, recurring calendars, full auth, deployment.

If something is unclear, write down a reasonable assumption in the README (§11) and carry on. Don't silently change a rule.

---

## 3. Tech stack

**Everything runs in Docker Compose**: the app (`next dev` with hot reload), Postgres, Vitest and Playwright. Nothing runs on the host, and the host's Node version doesn't matter. There is no production build or deployment (out of scope, §2).

Versions are pinned exactly (`.npmrc` has `save-exact=true`; the lockfile is committed). Each is an LTS release where the project has LTS, otherwise the newest stable. **Don't upgrade casually, and never take npm's `latest` tag on trust**:

| Tool | Version | Why |
|---|---|---|
| Node.js (image `node:26.14.0-trixie-slim`) | 26.14.0 | Active LTS until Oct 2027, EOL Apr 2029. Debian, not Alpine: Prisma's engine and Next's SWC are glibc-first |
| Next.js (App Router), React | 16.5.0, 19.3.1 | 16.x is Next's Active LTS |
| PostgreSQL (image `postgres:18.7-alpine`) | 18.7 | No LTS label; each major gets 5 years. 18 is supported to Nov 2030; 19.0 was too new |
| TypeScript (strict) | **6.0.3** | npm `latest` is 7.x, the Go port, which has no JS compiler API; Next's build type-check needs that API |
| Prisma, @prisma/client, @prisma/adapter-pg | **7.10.1** | npm `latest` is an 8.0 release candidate |
| Zod, Tailwind CSS (+ @tailwindcss/postcss) | 4.6.7, 4.3.5 | |
| Vitest, @playwright/test, tsx | 5.1.2, 1.65.2, 4.23.15 | Playwright's version is repeated in the Dockerfile `ARG PLAYWRIGHT_VERSION`; bump both together |

- UI and API in one Next.js app, using route handlers under `app/api/`. Next's docs for this exact version are in `node_modules/next/dist/docs/`; prefer them over memory.
- **Prisma 7** setup: the connection URL is in `prisma.config.ts` (not in `schema.prisma`), the client is generated to `generated/prisma` (import it from `generated/prisma/client`), and `lib/db.ts` connects through the `PrismaPg` driver adapter. `prisma migrate reset` no longer seeds, so `db:reset` runs the seed explicitly.
- **Zod** for server-side input validation. **Tailwind CSS 4**, with theme values from CSS variables (§8). The **Inter** font via `next/font`.
- **Vitest** for unit and integration tests against a real Postgres test database. **Playwright** (Chromium is baked into the app image) for end-to-end tests at phone width (390×844); it can also record the demo video.
- Package manager: **npm**. `package.json` `allowScripts` lists the only packages allowed to run install scripts (esbuild, prisma, @prisma/engines).

---

## 4. Data model (Prisma)

```prisma
enum BookingStatus {
  CONFIRMED
  CANCELLED
}

model Service {
  id          String    @id            // "phone-diagnosis" | "laptop-diagnosis"
  name        String
  description String
  pricePaise  Int
  durationMin Int       @default(30)
  bookings    Booking[]
}

model Slot {
  id       String    @id @default(cuid())
  startsAt DateTime  @unique @db.Timestamptz(3)
  endsAt   DateTime  @db.Timestamptz(3)
  bookings Booking[]
}

model Booking {
  id             String        @id @default(cuid())   // internal only, never used for access
  reference      String        @unique                // human-friendly, e.g. "FP-7Q2K" (display only, grants nothing)
  tokenHash      String        @unique                // sha256(token), hex
  idempotencyKey String        @unique
  requestHash    String                               // sha256 of the normalized request body
  status         BookingStatus @default(CONFIRMED)
  customerName   String
  customerEmail  String
  pricePaise     Int                                  // copied from Service at booking time
  durationMin    Int
  serviceId      String
  slotId         String
  service        Service       @relation(fields: [serviceId], references: [id])
  slot           Slot          @relation(fields: [slotId], references: [id])
  createdAt      DateTime      @default(now()) @db.Timestamptz(3)
  cancelledAt    DateTime?     @db.Timestamptz(3)

  @@index([slotId])
}
```

**The key constraint (Prisma can't express it in the schema).** Create the migration with `npx prisma migrate dev --create-only --name active_booking_per_slot`, then add this to its `migration.sql`:

```sql
-- At most one CONFIRMED booking per slot. Cancelled bookings don't count, so cancelling releases the slot.
CREATE UNIQUE INDEX "booking_one_confirmed_per_slot"
  ON "Booking" ("slotId")
  WHERE "status" = 'CONFIRMED';
```

Explain in the README that this index, not application code, is what guarantees "exactly one succeeds".

---

## 5. Seed data

`npm run db:seed` must be safe to run more than once: skip slots that already exist (upsert on `startsAt`).

- Services: the two from §2. Descriptions match the designs:
  - Phone: "Screen, battery, charging, water damage or software issues."
  - Laptop: "Won't boot, overheating, keyboard, slow or hinge problems."
- 6 slots, 30 min each, starting from **tomorrow in Asia/Kolkata** (IST is a fixed UTC+05:30 with no DST, so build the times from the IST date parts and convert to UTC):
  - Day 1: 10:00, 11:30, 16:00
  - Day 2: 10:30, 15:00
  - Day 3: 12:00
- Add `npm run db:reset` to drop, migrate and reseed for demos.

---

## 6. API

All responses are JSON. Errors look like `{ "error": { "code": "SLOT_TAKEN", "message": "…", ... } }`.

| Method & path | Purpose | Responses |
|---|---|---|
| `GET /api/services` | List services | 200 |
| `GET /api/slots` | Future slots with `available: boolean`, grouped by IST day in the UI | 200 |
| `POST /api/bookings` | Create a booking | 201 new · 200 idempotent replay · 400 validation · 409 `SLOT_TAKEN` / `SLOT_IN_PAST` · 422 `IDEMPOTENCY_KEY_REUSED` |
| `GET /api/bookings/:token` | View a booking by private token | 200 · 404 (same response for an unknown or malformed token) |
| `POST /api/bookings/:token/cancel` | Cancel a booking | 200 (returns `CANCELLED`; repeating it is a no-op 200) · 409 `ALREADY_STARTED` if the slot is in the past · 404 |

**POST /api/bookings body (Zod, `.strict()` or stripped):**
`{ serviceId: enum, slotId: string, name: string (trimmed, 1–80), email: string (email, lowercased, max 254), idempotencyKey: uuid }`

**Create-booking algorithm (in one `prisma.$transaction`):**
1. Validate the body. Compute `requestHash = sha256(serviceId|slotId|name|email)`.
2. If a booking exists with this `idempotencyKey`:
   - same `requestHash` → return **200** with the original booking **and the same private link** (the token can be rebuilt, see step 4).
   - different `requestHash` → **422** `IDEMPOTENCY_KEY_REUSED`.
3. Load the service and slot. If `slot.startsAt <= now()` → 409 `SLOT_IN_PAST`.
4. Make the token: `token = base64url(HMAC-SHA256(TOKEN_SECRET, idempotencyKey))` (32 bytes). It is unguessable without the server-only `TOKEN_SECRET`, and the server can rebuild it when replaying a retry, so a retried request gets the same link back without the raw token ever being stored. Store only `tokenHash = sha256(token)`.
5. Insert the booking with price and duration **copied from Service**.
6. Catch Prisma `P2002` **outside** the `$transaction` call. Postgres aborts a transaction after an error, so any re-read inside the callback fails. Then decide what happened by querying again, not from the constraint named in the error:
   - a booking exists with this `idempotencyKey` → a concurrent duplicate request won; return it as in step 2 (200, or 422 if the `requestHash` differs).
   - otherwise the slot has a CONFIRMED booking → **409 `SLOT_TAKEN`**, plus `alternatives`: the 2 nearest available future slots.
   - otherwise (a `reference` collision) → retry the insert with a new reference.

   Why not branch on `meta.target`: a concurrent same-key request breaks the `idempotencyKey`, `tokenHash` (the same key gives the same token) and slot-index constraints at once, and Postgres reports only one of them. Branching on the name can therefore return `SLOT_TAKEN` to a customer whose own booking succeeded. The shape of `meta` also differs between Prisma versions and driver adapters.
7. Return 201 `{ booking: {...}, privateUrl: "/b/<token>", replayed: false }` (200 and `replayed: true` on a retry).

**As built** (`lib/booking/*`, `app/api/**`; put these in the README):
- **Mutation-tested:** with the partial index dropped, 10 of 10 simultaneous requests booked the same slot. With "slot taken?" checked before "did my key win?", a double-click returned `[201, 409, 409, 409, 409]`. The tests now catch both.
- `requestHash = sha256(JSON.stringify([serviceId, slotId, name, email]))` on the normalized values (trimmed, email lowercased). A JSON array instead of `a|b|c`, so a name containing `|` can't collide with another body. A retry with the email typed in a different case is the same request.
- An unknown `slotId` gets **404 `SLOT_NOT_FOUND`** (assumption: it only happens with a tampered request or after a database reset). An invalid body gets 400 `VALIDATION_ERROR` with `fields: { name: "Enter your full name", … }`, and non-JSON gets 400 `INVALID_JSON`.
- `alternatives` are the 2 available future slots **nearest in time in either direction** (ties go to the earlier one): the design offers 10:00 when 11:30 is taken.
- References are `FP-` + 4 characters from an alphabet with no 0/O, 1/I/L or U. A reference collision is retried (up to 3 attempts).
- Cancel is `updateMany … where status = CONFIRMED`, so two simultaneous cancels both return 200. Cancelling at or after the start time gets 409 `ALREADY_STARTED`.
- Domain functions take `now` as a parameter, so tests control the clock. Tests call the route handlers directly (`tests/helpers/api.ts`) against `fixpoint_test`; `vitest.config.ts` refuses any database whose name doesn't end in `_test`.

**Retry semantics (write this into the README):**
- The client creates **one idempotency key per booking attempt**: a new UUID when the user lands on the details step with a chosen slot. It keeps that key across retries and double-clicks, and makes a new one if the slot or service changes.
- The submit button is disabled while the request is in flight; that's UX only, the server is the real guard.
- Retrying after a network error or 5xx is always safe: the same key either finds the booking already made or makes it once.

**Private link:**
- `/b/<token>` page → server looks up `sha256(token)`.
- The token never appears in logs. Redact `/b/*` and `/api/bookings/*` paths in any request logging.
- Responses never include `tokenHash`, internal `id`, or other customers' data.
- **Known limitation (put it in the README):** anyone who has the link can view and cancel the booking. There's no expiry or second factor. Possible improvements: send the link by email, add expiry, or require typing the booking email to cancel.

**Privacy:** don't log names or emails. Error responses must not echo database errors.

---

## 7. Screens (match the designs)

Designs: https://claude.ai/artifact/8VkDWwWWCDjkdbDsPskQLh. Build phone-first (390 px wide), then the desktop layout.

| # | Route / state | Key content |
|---|---|---|
| 1 | `/` Choose service | Title "What can we help with?". Two radio cards (icon, name, description, "₹299 · 30 min"). Note: "Flat diagnosis fee, not the repair price… Nothing to pay online." Sticky footer with price + **Continue** (pill button). |
| 2 | `/book/time` Pick a time | "Select a time", "Times in India Standard Time (IST)". 3 date tiles (Mon 7 / Tue 8 / Wed 9, with "1 left" in amber when only one slot remains). 2-column time chips; booked times struck through and disabled. Sticky summary "Mon, Dec 7 · 11:30 AM / Phone diagnosis · ₹299" + **Next**, announced with `aria-live="polite"`. |
| 3 | `/book/details` | "Confirm and book". Summary card with **Edit** links for time and service. Labelled "Full name" and "Email" fields. Errors appear under the field and are linked with `aria-describedby` / `aria-invalid`. Note: "We'll only use your email for this booking. No account needed." Button **Book appointment**, then "Free cancellation · No payment now". |
| 3b | Slot taken (409) | **Bottom sheet** over the kept form: "11:30 AM was just booked", "nothing was booked for you. Your name and email are saved". Two nearest alternatives as radio rows + **Book 10:00 AM instead** + "See all times". Moves focus into the sheet. |
| 3c | Server error (5xx/network) | Inline red alert "We couldn't confirm your booking… You have not been booked." Form values kept. **Try again** reuses the same idempotency key. Note: "Trying again is safe…" |
| 4 | `/b/[token]` confirmed | Green check, "You're all set, Asha". Card with date/time, IST, service, "Diagnosis fee ₹299", confirmation reference. Private link + **Copy** (shows "Copied"), with the warning "Anyone with this link can do the same, so don't share it." "What's next" text. **Add to calendar** (download an `.ics` file generated on the client; no integration). **Cancel booking**, with a confirmation step. |
| 5 | `/b/[token]` cancelled | Grey X, "Booking cancelled", time struck through, "Cancelled" badge, cancelled-at time, "₹0" fee. "This link keeps showing the cancelled booking as your record." **Book a new appointment**. |
| — | Loading | Grey placeholder tiles and chips, "Finding open times…" (`role="status"`), Next disabled. |
| — | No availability | Date tiles marked "Full", a "Fully booked for now" panel with **Check again**. |
| — | Desktop (≥1024 px) | Two columns: date tiles + 3-column time grid on the left, sticky booking summary card on the right. Wraps to one column on small screens. |

**Keep the user's state across steps:** store service, slot and form values in the URL plus `sessionStorage`, so going Back or recovering from an error never loses input.

**The one small interaction that saves effort (README):** the one-tap alternatives on a slot conflict. A dead end becomes a single tap with nothing retyped. The live summary bar and the "1 left" labels reduce uncertainty.

**As built** (`components/*`, `app/**/page.tsx`; deliberate departures from the designs go in the README):
- Each `page.tsx` is a server component: it checks the URL against the database and redirects bad input (unknown service → `/`; details for a gone slot → `/book/time?…&notice=unavailable`). It then renders one client component (`ServiceScreen`, `TimeScreen`, `DetailsScreen`, `BookingView`).
- **State:** `service` and `slot` live in the URL, updated with `history.replaceState`, so there's no server round trip. **Name and email live only in `sessionStorage`** (`lib/draft.ts`), never in the URL, because URLs end up in history and logs. That's our reading of "URL plus sessionStorage".
- **Idempotency key per attempt** (`attemptFor`): kept while the service and slot are the same, new otherwise, and also held in a `useRef` so it survives blocked storage. After a lost response (`failed`), every set of details sent is kept in `attempt.unconfirmed` (an array, `withUnconfirmed`). If a retry with edited details gets 422, the client re-sends each kept set with the same key to recover the booking that did go through. `loadDraft` drops a stored attempt whose key isn't a UUID or whose service is unknown.
- **Recovery after reload or Back** (`lib/recover.ts`): a lost booking holds its own time, so `/book/details` redirects to `/book/time?notice=unavailable`. On first load the time screen re-sends the kept details with the same key, but only while that time shows as taken (so it can't book a time the customer left), and opens the booking if it exists. The "Nothing was booked for you" notice is shown only after that check.
- **Error pages** use `retry()` (Next 16.3+), not `reset()`, which re-renders without fetching again. `app/error.tsx` makes no claim about bookings; `app/b/[token]/error.tsx` says the link still works.
- **Slots load in the browser** (`fetchSlots`), so the loading skeleton is real and Back or "See all times" always shows fresh availability.
- **Native elements instead of ARIA widgets:** date tiles are a radio group, not the design's `role="tablist"`. The conflict sheet and the cancel confirmation are `<dialog>` + `showModal()`, which gives focus trap, Escape and the inert background for free. Screen 1's Close (X) is left out, since there's nowhere to close to.
- **No `autoFocus` inside dialogs:** React writes the attribute only in server HTML. After a client-side navigation (straight from booking), `showModal()` focused "Yes, cancel booking". The cancel dialog calls `.focus()` on "Keep my booking" after `showModal()`; the keyboard-only e2e test cancels without a reload to cover it.
- **Copy changes from the designs:** server error: "this booking isn't confirmed" (after a lost response we don't know that nothing was booked). Confirmation adds "You'll pay the ₹299 diagnosis fee at the shop". The `.ics` file leaves out the private link, because calendars sync and get shared.
- **Client/server boundary:** `lib/booking/index.ts` has `import 'server-only'`, so client code imports `lib/booking/schema` and `lib/booking/nearest` directly. Vitest aliases `server-only` to `tests/setup/server-only-stub.ts`.
- `lib/time.ts` normalizes the space before AM/PM to U+00A0, because ICU versions differ, which would otherwise cause hydration mismatches.

---

## 8. Design system

Clean US-product style (Airbnb / Calendly): white background, black pill buttons, minimal colour.

`app/theme.css`. Every component reads these values; to re-skin for ROVE, change `--accent` and `--font` only:

```css
:root {
  --accent: #111111;     /* primary buttons, selected states, progress */
  --on-accent: #FFFFFF;
  --bg: #FFFFFF;
  --muted: #6B6B6B;      /* secondary text (≥4.5:1 on white) */
  --btn-radius: 999px;
  --font: var(--font-inter), -apple-system, system-ui, sans-serif;
}
```

Tailwind 4 has no config file: `app/globals.css` maps these variables to utilities in `@theme inline` (`bg-accent`, `text-on-accent`, `text-muted`, `rounded-btn`, `font-sans`), and the fixed colours and radii below in `@theme` (`text-ink`, `border-line`, `bg-soft`, `text-error`, `rounded-card`, `rounded-field`…).

Fixed colours: text `#111111`, borders `#E4E4E7` / dividers `#F0F0F0`, inputs `#A1A1AA`, soft fill `#F4F4F5`, success `#047857`, warning `#B45309` (background `#FEF3C7`), error `#B00E1A` (border `#C1121F`, background `#FFF5F5`).

Type: headings 28 px/700/−0.025em (36 px on desktop), body 15–16 px, captions 13 px. Radii: cards 16, inputs and chips 12, buttons pill. Touch targets ≥44 px, primary buttons 52–54 px tall.

**Accessibility checklist:** real `<button>`/`<a>`/`<label>`, visible focus ring (`outline: 3px solid` with an offset), contrast ≥4.5:1, radios as native inputs (visually styled), errors linked to their fields, focus moved to the error summary or sheet, `prefers-reduced-motion` respected (any motion is short and optional), and the whole flow works with the keyboard alone.

---

## 9. Tests (required)

**Vitest (integration, real Postgres test database):** Compose gives the app container `DATABASE_URL_TEST` (the `POSTGRES_DB` + `_test` database, `fixpoint_test` by default, created by `docker/initdb/01-test-db.sh`). A Vitest `globalSetup` copies it into `DATABASE_URL` before the Prisma client is imported and runs `prisma migrate deploy` against it, and tables are truncated between tests. So tests never touch the dev database.
1. **Concurrency (main invariant):** fire 2 (and 10) `createBooking` calls for the same slot with `Promise.all`, each with a different key → exactly one 201, the rest 409 `SLOT_TAKEN`, and exactly one CONFIRMED row in the database.
2. **Idempotent retry:** the same key and body sent twice (sequentially and concurrently) → one row; the second response is a replay.
3. Same key with a different body → 422.
4. Client-sent `price` / `pricePaise` is ignored → the stored price equals the service price.
5. A past slot → 409 `SLOT_IN_PAST`.
6. Cancel → status CANCELLED and the slot is available again; a new booking on it succeeds. Cancelling twice → still 200.
7. An unknown or malformed token → 404; the response never contains `tokenHash` or the email of another booking.

**Playwright (390×844):** happy path → reload the `/b/<token>` page → cancel → slot appears free again. Plus a conflict path: book the slot in the background through the API, then submit in the UI → sheet appears and the name and email are still filled in.

**Verification note (`docs/VERIFICATION.md`):** commands, output excerpts, and clear labels for what was automated and what was checked manually (for example screen-reader checks, real double-clicks).

---

## 10. Commands and files

Everything goes through Compose. Use `exec` (not `run`) while the stack is up: `run` starts a second container on the same bind mount, and a second `next dev` refuses to start.
```
cp .env.example .env            # set TOKEN_SECRET and POSTGRES_PASSWORD; on Linux also HOST_UID/HOST_GID (id -u / id -g)
docker compose up --build       # http://localhost:3000, hot reload. First run: npm ci, migrate, seed
docker compose exec app npm test                 # vitest
docker compose exec app npm run test:e2e         # playwright; report in playwright-report/, videos in test-results/
docker compose exec app npm run test:e2e:ui      # watch tests: Playwright UI mode at http://localhost:9323 (Ctrl+C to stop)
docker compose exec app npm run test:e2e:report  # last HTML report, with traces of failures, at http://localhost:9323
docker compose exec app npx tsx demo/record-demo.ts  # local only (demo/ is gitignored): silent demo video → demo-output/; resets the DB
docker compose exec app npm run typecheck
docker compose exec app npm run db:reset         # drop, migrate, reseed (demo reset)
docker compose exec app npx prisma migrate dev --create-only --name <name>
docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'  # inspect the database (port not published)
docker compose down -v                           # stop and wipe the database

docker compose exec app npx vitest run tests/seed-slots.test.ts   # one test file
docker compose exec app npx vitest run -t "SLOT_TAKEN"            # tests whose name matches
docker compose exec app npx playwright test e2e/smoke.spec.ts     # one spec (headless only; no display in the container)
```

What `docker compose up` does (`docker/entrypoint.sh`, on every start): runs `npm ci` only if `package-lock.json` changed since the last install, then `prisma generate`, `prisma migrate deploy` and `prisma db seed`, then `npm run dev`. To add a dependency: `docker compose exec app npm install <pkg>@<exact-version>`.

`.env.example` (no secrets) lists every key. **All settings and credentials come from `.env`; `docker-compose.yml` holds none.** Compose passes each container only what it needs and builds `DATABASE_URL` / `DATABASE_URL_TEST` from the `POSTGRES_*` values. Every key is required (`${VAR:?}`): a missing one stops compose with a message naming it. Only `PRISMA_HIDE_UPDATE_MESSAGE` stays in the compose file, as a fixed project setting. Hints go on the line above a key, never after it: dotenv parsers differ on inline comments, and `KEY=   # hint` could become the value.
- `TOKEN_SECRET`: `openssl rand -base64 32`. The app exits at boot (`instrumentation.ts` → `lib/startup-checks.ts`) while it's still the placeholder. Vitest generates its own random one each run (`vitest.config.ts`), so tests never see the real one.
- `POSTGRES_PORT`: 5432. The `db` container also gets it as `PGPORT`, which Postgres (and `pg_isready`, `psql`) read as the port, so the server listens where the URL points.
- `POSTGRES_HOST`: `db`, the compose service. Another host works only if it also has the `_test` database, since `docker/initdb/` runs only in the compose `db`.
- `POSTGRES_USER` / `POSTGRES_PASSWORD` / `POSTGRES_DB`: the password from `openssl rand -hex 16` (letters and digits only: it goes into a URL). Vitest uses `POSTGRES_DB` + `_test`. Postgres applies these only when the volume is first created: to change them later, `ALTER USER` in psql or `docker compose down -v`.
- `APP_PORT` / `PLAYWRIGHT_UI_PORT`: host ports (3000, 9323); the container side is fixed.
- `HOST_UID` / `HOST_GID`: `id -u` / `id -g` on Linux; Docker Desktop can keep 1000.

Suggested layout:
```
app/                 # routes: /, /book/time, /book/details, /b/[token], api/*
components/          # one *-screen.tsx per step, booking-view (screens 4–5), conflict-sheet, booking-shell, ui/ primitives
lib/booking/         # createBooking, cancelBooking, getBookingByToken, availability (pure domain logic, tested)
lib/time.ts          # IST helpers and display formatting (pure, shared by server and browser)
lib/draft.ts         # sessionStorage draft + idempotency key per attempt (browser)
lib/api-client.ts    # typed browser calls to the API; lib/api-types.ts the JSON shapes; lib/ics.ts calendar file
lib/token.ts         # HMAC token from idempotency key + sha256 hash
lib/db.ts            # the single PrismaClient (PrismaPg adapter)
lib/http.ts          # json/error helpers, no-store + no-referrer headers, BookingError → HTTP status map
lib/env.ts           # getTokenSecret(); lib/startup-checks.ts calls it at boot
prisma/              # schema, migrations (incl. partial index), seed.ts + seed-data.ts (pure, unit-tested)
generated/prisma/    # generated client (gitignored)
docker/              # entrypoint.sh, initdb/01-test-db.sh (creates POSTGRES_DB + "_test")
tests/               # vitest
e2e/                 # playwright: booking (journeys), a11y (axe), screens (screenshots → test-results/screens/), smoke
docs/VERIFICATION.md
```

Keep route handlers thin: parse with Zod → call `lib/booking/*` → map domain errors to HTTP.

**Setup pitfalls.** The first group is already handled; don't undo it without re-testing:
- **Stale server code:** `npm run dev` passes `--no-server-fast-refresh`. With Next 16's server fast refresh on, a request with no browser attached (`curl`, a fresh Playwright page) kept getting the old server code after an edit, even though the log said "Compiled".
- **Missed saves:** `next.config.ts` sets `watchOptions.pollIntervalMs: 1000`. In the container, Turbopack's native watcher misses saves that replace the file (vim, Emacs, JetBrains "safe write", `sed -i`). Measured cost: about 4–17% of one core while idle.
- **File ownership:** the image remaps its `node` user to `HOST_UID`/`HOST_GID`, so the lockfile, migrations, `node_modules` and `generated/` written by the container belong to the host user (1003 on this machine).
- **Database:** no published port (5432 and 5433 were already taken on this host). Postgres 18 images keep data under `/var/lib/postgresql/18/`, so the volume is mounted at `/var/lib/postgresql`. The healthcheck uses TCP (`-h 127.0.0.1`), because during first init the image runs a temporary socket-only server. `docker/initdb/` only runs on an empty volume, so after changing it, run `docker compose down -v`.
- **Compose file kept bare** (explanations live here): `shm_size: 1gb` because Chromium needs more than Docker's 64 MB `/dev/shm`; the Playwright UI port is bound to `127.0.0.1` because UI mode can run commands in the container; `$$` in the healthcheck leaves the expansion to the container's shell; `${VAR:?}` makes every `.env` key required (compose names the missing key).
- **Logs:** `next.config.ts` `logging.incomingRequests.ignore` keeps `/b/*` and `/api/bookings/*` out of the request log (verified: token paths absent from both the terminal and `.next/dev/logs/next-development.log`). Never `console.log` a token, name or email.
- **Noise you can ignore:** an empty `cache/` folder at the root (Next telemetry, gitignored). `next.config.ts` turns off `agentRules`/`agentUpgrade`, so `next dev` no longer writes `AGENTS.md`.

Also handled while building the features:
- **Caching:** every page and API route is `force-dynamic`.
- **Private pages:** `next.config.ts` `headers()` sends `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex` on `/b/*`; the API routes set the first two themselves (`lib/http.ts`). Verified with curl. The request log does show `POST /api/bookings`, which carries no token.
- **E2E:** `e2e/global-setup.ts` runs `npm run db:reset`, which wipes bookings made by hand. Only 6 slots are seeded, so every test cancels what it booked (`trackBooking` / `cancelTrackedBookings` in `e2e/helpers.ts`). Without that, the specs ran out of slots when run together.
- **Console errors:** `e2e/screens.spec.ts` fails on any console error or page error, which is how hydration mismatches would show up.

Still to keep in mind:
- **Next.js 15+:** `params` and `searchParams` in pages and route handlers are Promises; await them.
- **Seed on every start:** the same day it adds nothing. On a later day "tomorrow" moves, so it adds the next three days' slots. That's deliberate: a reviewer who runs the app days later still sees bookable times. Put it in the README assumptions. Use `db:reset` for a clean demo.
- **Dev server speed:** `next dev` compiles each route on its first request, so warm up the routes before recording the demo video.

---

## 11. README must cover (graded)

- Setup, seed, run and test commands (from §10).
- **Assumptions:** fee paid offline / no payment now; seeded "appointments" = bookable slots; times relative to the seed date; English only; IST only.
- **Three key product/design decisions:** (1) availability before details, (2) the conflict recovery sheet that keeps input, (3) the confirmation page as the single source of truth via the private link.
- **Three sources of effort in the original process, with one fix built and one automation proposed:**
  1. Customers re-enter details after the form fails or a slot is taken → **built:** details kept and one-tap alternatives.
  2. Staff field "is my booking confirmed?" calls because confirmations are vague → built: clear status page with a private link. **Proposed automation:** an automatic reminder message with the private link 24 hours before (not built; no email/SMS allowed).
  3. Staff sort out double bookings by hand → removed by the DB constraint.
- **Measurement:** steps to book (observed: count of screens and fields, old vs new), re-entry events (observed in tests/e2e), and staff interventions such as double-booking fixes and confirmation calls (**hypothesis**, not measured).
- Architecture, data model, API boundaries, concurrency control, private-link access and its limitation.
- **AI assistance used:** UI designs and planning drafted with Claude; list which decisions were yours.
- What was implemented and what is only proposed; known limitations; what you'd do with more time.

---

## 12. Submission checklist

- [x] Repo with lockfile, `.env.example`, all commands working from a fresh clone (pushed 8 Dec to github.com/Priya-Thirupathi/fix-point, public; an anonymous clone passed typecheck, 50 Vitest, 17 Playwright)
- [x] README (§11)
- [x] `docs/VERIFICATION.md` with concurrency and retry evidence
- [x] Phone-width screen recording: happy path, an error/recovery path, booking still there after reload (narrated, on Google Drive, linked in the README)
- [ ] Email to careers@rovedashcam.com before **Tue 8 Dec**

## Suggested order of work

1. ~~Docker + Prisma schema + partial-index migration + seed~~ **Done 6 Dec 2026**: the Compose stack, pinned versions, both migrations, seed + unit tests, and a Playwright smoke test, all verified from a fresh clone.
2. ~~`lib/booking` domain functions + Vitest concurrency/idempotency tests~~ **Done 6 Dec 2026**: 25 integration tests over §9 items 1–7, green across repeated runs and mutation-tested (see §6 "As built").
3. ~~API route handlers~~ **Done 6 Dec 2026**: all five §6 routes, smoke-tested live through `next dev`. Token, name and email are absent from both logs.
4. ~~UI screens 1 → 5, then the conflict, error, loading and empty states, then desktop~~ **Done 7 Dec 2026**: every design screen and state, plus a not-found page and an error page. Screenshots of each state were compared against the designs. 16 Playwright tests (journeys, lost-response retry, keyboard-only, axe on every state, screenshots) and 48 Vitest tests are green on two consecutive runs. Not verified: real screen readers and real phones/Safari.
5. README, VERIFICATION.md, recording (the Playwright e2e specs the brief requires are already written). **7 Dec 2026:** README, `docs/VERIFICATION.md` and `docs/screens/` written. A fresh copy of the staged files was built and tested from scratch (typecheck, 48 Vitest, 16 Playwright, both mutation checks, live race/retry/restart/log checks). `git init` done, nothing committed or pushed. Silent demo recorded (`demo/record-demo.ts`, kept local and gitignored by decision, not committed: 2× screenshots in a loop, encoded to VP9 WebM with Playwright's bundled ffmpeg, because `recordVideo` captures at 1× and pads with grey) with a timed narration script and `.srt` in `demo-output/`; Priyadharshini does the voice-over. Decided 8 Dec: no `TOKEN_SECRET` auto-generation (setup stays `openssl rand`); database credentials moved out of `docker-compose.yml` into `.env` (`POSTGRES_USER/PASSWORD/DB`, required, no defaults in the repo). **8 Dec code review:** 15 findings, all verified against the code; 14 fixed (lost-booking recovery after reload, all unknown-outcome details kept, attempt kept in memory, `retry()`, honest error and cancel copy, `.ics` escaping, IST "Last checked", 44 px targets, e2e booking tracking), listed in `docs/VERIFICATION.md` §10. 50 Vitest + 17 Playwright green, and the new e2e test fails under both mutations. README AI section completed 8 Dec (the three key decisions are Priyadharshini's). Pushed 8 Dec; the narrated video is on Google Drive, linked in the README. Still to do: the email.
