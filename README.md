# FixPoint: repair booking that tells you where you stand

A small booking app for a fictional repair shop. A customer picks a diagnosis, sees open times **before** giving any
personal details, books with a name and an email, and gets a private link that always shows the booking's current
state and lets them cancel. Two people can never hold the same appointment, and a retried or double-clicked
submission never books twice.

<p>
  <img src="docs/screens/01-service.png" width="190" alt="Choose a service">
  <img src="docs/screens/02c-time-selected.png" width="190" alt="Pick a time">
  <img src="docs/screens/03c-details-conflict.png" width="190" alt="Slot taken: one-tap alternatives">
  <img src="docs/screens/05a-confirmed.png" width="190" alt="Confirmed booking page">
</p>

**Demo video, narrated, at phone width:** [fix-point-walkthrough.mp4 on Google Drive](https://drive.google.com/file/d/1qiGlImcIezK_Hfx-7IGG6FiznHvpvXWP/view?usp=sharing). It shows a normal
booking, someone else taking the time first, a lost reply retried safely, and reopening, cancelling and rebooking
through the private link.

All 19 screenshots (every state, phone and desktop) are in [`docs/screens/`](docs/screens). How it was tested, with
command output, is in [`docs/VERIFICATION.md`](docs/VERIFICATION.md).

---

## Run it

Needs Docker with Compose v2, and port 3000 free (or another port: `APP_PORT` in `.env`). Everything (app, Postgres, tests, Chromium) runs in containers;
nothing is installed on the host.

```bash
cp .env.example .env              # then fill in the two secrets:
                                  #   TOKEN_SECRET:      openssl rand -base64 32
                                  #   POSTGRES_PASSWORD: openssl rand -hex 16
                                  # Linux only: set HOST_UID / HOST_GID to the output of `id -u` / `id -g`
docker compose up --build         # http://localhost:3000. First run builds the image and runs npm ci, then
                                  # migrates and seeds. Bookings persist in a Docker volume across restarts.
```

| Task | Command (in a second terminal, while the stack is up) |
|---|---|
| Unit + integration tests (Vitest, real Postgres) | `docker compose exec app npm test` |
| End-to-end tests (Playwright, 390×844) | `docker compose exec app npm run test:e2e` |
| Watch the e2e tests run in your browser | `docker compose exec app npm run test:e2e:ui`, then open http://localhost:9323 |
| Type check | `docker compose exec app npm run typecheck` |
| Reset the demo data (drop, migrate, seed) | `docker compose exec app npm run db:reset` |
| Seed only (safe to repeat) | `docker compose exec app npm run db:seed` |
| Stop and wipe the database | `docker compose down -v` |

The e2e run resets the demo database first, so bookings you made by hand are cleared. Vitest uses a separate
database, `POSTGRES_DB` + `_test` (`fixpoint_test` with the example values), and never touches the demo data.

All settings and secrets live in `.env`, which git ignores; the repository holds none. `docker-compose.yml` passes
each container only what it needs and builds the two database URLs from `POSTGRES_HOST`, `POSTGRES_PORT`,
`POSTGRES_USER`, `POSTGRES_PASSWORD` and `POSTGRES_DB`. Compose refuses to start while a required value is empty, and the app refuses to boot while
`TOKEN_SECRET` is still the placeholder.

---

## What's built, and what's only proposed

| | Status |
|---|---|
| The whole journey: choose a service → see times → book with name and email → reopen the private link → cancel and release the time | **Built** |
| States: loading, validation, no availability, slot conflict, server error / lost response, confirmed, cancelled, unknown link | **Built** |
| Phone layout (from 390 px) and a two-column desktop layout (from 1024 px) | **Built** |
| Exactly one booking per appointment under concurrency (database constraint) | **Built**, tested with 2 and 10 simultaneous requests |
| Retries and double-clicks never duplicate (idempotency key) | **Built**, tested sequentially, concurrently and with a lost response |
| Add to calendar (`.ics` generated in the browser) | **Built** |
| Reminder message with the private link 24 hours before | **Proposed** (email/SMS are out of scope) |
| Requiring the booking email to cancel, link expiry, rate limiting | **Proposed** (see limitations) |

---

## Assumptions

- **Payment:** the diagnosis fee is paid at the shop. The app collects nothing and says "No payment now".
- **"Appointments" are bookable slots.** One technician, so a slot holds one booking whichever service it's for.
- **Times are relative to when the database is seeded:** six slots over the three IST days after the seed date. The
  seed runs on every start and skips slots that exist, so on a later day it adds that day's next three days. A
  reviewer who runs the app a week later still sees bookable times. `db:reset` gives a clean demo.
- **IST only and English only.** Every time is stored as a real UTC timestamp and shown in Asia/Kolkata, labelled IST.
- **An unknown slot id gets 404 `SLOT_NOT_FOUND`.** That only happens after a tampered request or a database reset.
- **Name and email are kept in the browser's `sessionStorage`, never in the URL.** The brief asks for state "in the URL
  plus sessionStorage". The service and time go in the URL, so Back and reload work. Personal details stay out of
  it, because URLs end up in browser history and server logs.

---

## Three key product and design decisions

**1. Show open times before asking who you are.** The old form asked for contact details first. Here the customer
commits nothing until they've seen a time that works. The service is preselected, so the shortest path is
**3 screens, 4 taps and 2 typed fields**. Each date tile says how many times are open ("2 open", or "1 left" in
amber), so there's no hunting through full days. A sticky summary keeps the chosen service, time and price in view and
is announced to screen readers.

*Alternative considered:* one long page with everything. It's fewer clicks on desktop, but on a phone it puts the
form and the time grid in competition. It also makes "availability before details" a scroll position instead of a
guarantee.

**2. When someone else takes the time first, it's one tap to recover, and nothing is retyped.** The database decides
who wins (see Concurrency). The loser gets a sheet over their form:
- "11:30 AM was just booked … nothing was booked for you. Your name and email are saved".
- The two nearest open times, the closest preselected.
- **Book 10:00 AM instead**, which books straight away with the details they already typed.

This is the one small interaction the brief asks for: a dead end becomes a single tap.

*Alternatives considered:*
- **Holding a slot while the customer types:** it removes the race, but with no accounts anyone can hold every
  slot. Holds also need expiry jobs, and they make the calendar look full when it isn't.
- **A plain error that sends them back:** it loses their place and makes them search again.

**3. The private link is the booking's single source of truth.** The confirmation isn't a one-off "thank you"
screen; it is the booking page at `/b/<token>`. Reloading it, reopening it later or sharing it with yourself on
another device all show the same thing:
- the state: confirmed or cancelled, with when it was cancelled;
- the time, the service and the fee;
- a reference for the phone (`FP-7Q2K`, no 0/O, 1/I/L or U).

After cancelling, the same link stays as the record ("This link keeps showing the cancelled booking as your record").
That answers "is my booking confirmed?" without a phone call.

---

## Effort in the original process

| Source of effort | What we did |
|---|---|
| **Customers re-enter details** when the form fails or the last slot goes to someone else | **Built.** Details survive errors, Back and reloads. A conflict offers one-tap alternatives. A lost response or 5xx shows **Try again**, which is safe: the retry reuses the idempotency key, so it returns the booking if the first attempt went through. |
| **Staff take "is my booking confirmed?" calls** because confirmations are vague | **Built:** the status page behind the private link, with a reference to quote. **Proposed automation:** a scheduled job, every 15 minutes, finds confirmed bookings starting in 24–25 hours and sends each customer a reminder with their private link and a cancel shortcut. The server can rebuild a booking's link from its stored idempotency key, because the token is an HMAC of it, so the job needs no stored links. Not built: the brief rules out email and SMS. |
| **Staff sort out double bookings by hand** | **Removed.** A partial unique index in Postgres makes a second confirmed booking for one slot impossible, whatever the application code does. |

The service names were also unexplained. Each service now carries a plain description, its price and duration, and
a note that it's a flat diagnosis fee, not the repair price.

### How we'd measure it

| Measure | What we have |
|---|---|
| Steps to book | **Observed** in the e2e happy path: 3 screens, 4 taps, 2 typed fields (the Laptop service adds 1 tap). The brief doesn't describe the old form's fields, so no before/after number is claimed. |
| Re-entry after a conflict or error | **Observed** in the e2e tests: 0 fields retyped after a conflict (one tap books an alternative) and after a lost response (Try again). |
| Duplicate and double bookings | **Observed** in tests: 1 booking from 2 or 10 simultaneous requests for one slot; 1 booking from 20 rounds of simultaneous copies of a request. |
| Staff interventions: confirmation calls and double-booking fixes | **Hypothesis, not measured.** We'd expect double-booking fixes to go to zero, and confirmation calls to drop once customers have a status page (more so with the reminder). To measure: tag calls by reason for two weeks before and after. In the app, count `SLOT_TAKEN` responses and how many end in an alternative booked within a minute; also the median time from the first screen to a confirmed booking. |

---

## Architecture

One Next.js 16 app (App Router) serves both the pages and a small JSON API. Postgres 18 is accessed through Prisma 7.
TypeScript is strict throughout.

```
app/                     routes. Each page.tsx is a server component: it validates the URL, then renders one client component
  page.tsx               /                  choose a service
  book/time/             /book/time         pick a time (slots load in the browser, so the loading state is real)
  book/details/          /book/details      name + email, conflict sheet, server-error recovery
  b/[token]/             /b/<token>         the booking: confirmed or cancelled, copy link, add to calendar, cancel
  api/…                  JSON API, thin handlers: Zod parse → lib/booking → map domain errors to HTTP
components/              one *-screen.tsx per step, booking-view, conflict-sheet, booking-shell, ui/ primitives
lib/booking/             domain logic: createBooking, cancelBooking, getBookingByToken, availability (server-only)
lib/token.ts             private-link tokens        lib/time.ts   IST formatting, shared by server and browser
lib/draft.ts             sessionStorage draft and the idempotency key for each attempt (browser)
prisma/                  schema, migrations (including the partial unique index), idempotent seed
```

- **Server and client stay apart on purpose.** `lib/booking/index.ts` imports `server-only`, so a client component
  that reaches for database code fails the build instead of shipping Prisma to the browser.
- **Domain functions take `now` as a parameter,** so tests control the clock.
- **Every page and API route is rendered per request** (`force-dynamic`), and API responses are `no-store`, so
  availability is never served from a cache.

### Data model

```
Service  id ("phone-diagnosis"), name, description, pricePaise (29900 / 49900), durationMin (30)
Slot     id, startsAt (unique, timestamptz), endsAt             ← not tied to a service: one technician
Booking  id (internal only)        reference "FP-XXXX" (display only, grants nothing)
         tokenHash (sha256 of the private token, unique)   idempotencyKey (unique)   requestHash
         status CONFIRMED | CANCELLED   customerName   customerEmail
         pricePaise, durationMin   ← copied from Service at booking time, never from the client
         serviceId, slotId, createdAt, cancelledAt

UNIQUE INDEX booking_one_confirmed_per_slot ON Booking (slotId) WHERE status = 'CONFIRMED'
```

Prices are integers in paise. Times are stored as UTC timestamps and formatted for Asia/Kolkata with `Intl`.

### API

| Method and path | Purpose | Responses |
|---|---|---|
| `GET /api/services` | the two services | 200 |
| `GET /api/slots` | future slots with `available` | 200 |
| `POST /api/bookings` | book | 201 created · 200 replayed retry · 400 `VALIDATION_ERROR` (one message per field) / `INVALID_JSON` · 404 `SLOT_NOT_FOUND` · 409 `SLOT_TAKEN` (with 2 `alternatives`) / `SLOT_IN_PAST` · 422 `IDEMPOTENCY_KEY_REUSED` |
| `GET /api/bookings/:token` | view by private token | 200 · 404 (identical for unknown and malformed tokens) |
| `POST /api/bookings/:token/cancel` | cancel | 200 (repeating is a no-op) · 409 `ALREADY_STARTED` · 404 |

- **The request body is validated with Zod** and accepts only `serviceId`, `slotId`, `name`, `email` and
  `idempotencyKey`. A `price` or `pricePaise` sent by the client is dropped. The server reads price and duration
  from `Service` and checks that the slot is in the future, inside the transaction.
- **Errors have one shape,** `{ error: { code, message, … } }`. Unexpected errors return a generic 500 and log
  only the error's kind, never the request, a database message or customer data.

### Concurrency control: exactly one booking per appointment

Postgres enforces it, not the application. The partial unique index allows at most one `CONFIRMED` booking per
slot. When two requests race for the last appointment, both `INSERT`s run and Postgres lets exactly one commit; the
other fails with a unique violation. Cancelled bookings fall outside the index, so cancelling frees the slot
immediately.

After a unique violation, the transaction has already rolled back. `createBooking` then **looks at the data**
instead of trusting which constraint Postgres named:
1. If a booking with this request's idempotency key exists, it was a concurrent copy of the same request: return
   that booking.
2. Otherwise, if the slot has a confirmed booking, it was taken: return 409 `SLOT_TAKEN` with the two nearest open
   times.
3. Otherwise the random reference collided: retry with a new one, up to 3 attempts.

This order matters. A double-click violates three constraints at once (key, token hash and slot), Postgres reports
only one of them, and checking the slot first told a customer whose booking had succeeded that it was taken.
Mutation testing caught that: see VERIFICATION.md.

*Alternatives considered:*
- **Check-then-insert in application code:** this has the race the brief describes.
- **`SELECT … FOR UPDATE` on the slot row:** correct, but every code path that writes a booking must remember to take
  the lock.
- **`SERIALIZABLE` isolation:** needs a retry loop around every booking.
- **The index:** it holds for every writer, including ones that don't exist yet, and costs one migration.

### Retries and double-clicks

- **One idempotency key (a UUID) per booking attempt.** The browser creates it when the customer reaches the details
  step with a chosen service and time. It keeps the key across retries, double-clicks and reloads, and makes a new
  one if the service or time changes.
- **What the server does with a key:**
  - Same key, same body: returns the original booking and **the same private link** (200, `replayed: true`).
  - Same key, different body: 422.
  - The body is compared after normalising it (trimmed, email lowercased), so retyping the email in another case is
    still the same request.
- **Retrying after a network error, a timeout or a 5xx is always safe:** the same key either finds the booking or
  makes it once. While a request is in flight the button shows "Booking…" and further clicks are ignored. It
  stays focusable (`aria-disabled`), so keyboard and screen-reader focus isn't lost. That's UX only; the server is
  the guard.
- **A lost response is handled explicitly.** If the booking went through but the reply never arrived, the customer
  sees "We couldn't confirm your booking", not "you have not been booked", because we don't know which it was. Try
  again shows the booking that was made. The browser keeps every set of details sent with an unknown outcome. If the
  customer edits their details before retrying, the server answers 422 for the changed body, and the browser re-sends
  the kept details under the same key to recover the booking that did go through.
- **Reloading or going Back after a lost response also finds the booking.** The customer's own booking now holds
  the time, so the details page sends them back to pick another. Before saying "nothing was booked", the time
  screen re-sends the kept details with the same key. The server checks the key before the slot, so this returns
  the booking if it exists and can't create a second one. It only runs while that time shows as taken, so it never
  books a time the customer has moved away from.

### Private link access

- **The link is `/b/<token>`.** `token = base64url(HMAC-SHA256(TOKEN_SECRET, idempotencyKey))`, 32 bytes. It can't
  be guessed without the server-only secret, and the server can rebuild it to answer a retry with the same link.
- **Only `sha256(token)` is stored,** so a database leak doesn't leak working links.
- **Neither the internal id nor the reference opens a booking.** Unknown and malformed tokens get the same 404.
- **The token stays out of logs.** `/b/*` and `/api/bookings/*` are excluded from Next's request log.
- **Booking pages are private:** they're sent with `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and
  `X-Robots-Tag: noindex`.
- **API responses list exactly what a link holder may see:** a whitelist, so a new column never leaks by default.
- **Names and emails are never logged.**

**Limitation:** the link is a bearer credential. Anyone who has it can see the booking (including the name and
email) and cancel it, and it never expires. Possible improvements: email the link instead of only showing it, ask
for the booking email before cancelling, expire links some time after the appointment, and add rate limiting to
lookups.

---

## Testing

| Suite | What it covers |
|---|---|
| **Vitest: 50 tests on a real Postgres test database** | 2 and 10 simultaneous bookings for one slot; retries sequential and concurrent (20 rounds); 422 on key reuse; client price ignored; past and unknown slots; validation; cancel frees the slot, twice is a no-op, two at once both succeed, not after start; private-link access and what responses never contain; seed slots (IST dates, month and year rollover); IST formatting; the draft and idempotency key; nearest alternatives; the `.ics` file |
| **Playwright: 17 tests at 390×844 in Chromium** | Happy path through reload and cancel to the time being free again; conflict (sheet, kept details, one-tap alternative); lost response then Try again (same link, no duplicate); two lost responses with edited details, then a reload (finds the booking that was made); keyboard-only journey including cancel; invalid details; axe WCAG 2.2 AA with zero violations on every screen and state, phone and desktop; screenshots of every state, failing on any console error |

The concurrency and retry tests were mutation-tested: they fail when the code they protect is broken on purpose.
Details and output are in [`docs/VERIFICATION.md`](docs/VERIFICATION.md).

**Checked by hand, or not at all:** see the end of VERIFICATION.md. In short:
- **Checked by hand:** the journey in a desktop Chrome.
- **Not checked:** real screen readers (VoiceOver, TalkBack, NVDA), real phones and Safari, and Docker on macOS or
  Windows.

---

## Known limitations

- **The private link is the only access** (see above).
- **A link lost before it was ever seen can only be recovered in the same tab.** If the response is lost, Try
  again, a reload or Back finds the booking, because the tab still holds the key and the details sent. In a new
  tab, another browser or a private window the key is gone (`sessionStorage` belongs to one tab), and so it is when
  the browser blocks storage and the tab is reloaded. Booking the same time again then shows "was just booked",
  though the customer took it themselves. Emailing the link would fix this.
- **No rate limiting.** One person could book every slot with made-up emails. It needs per-IP and per-email limits, or
  email verification.
- **One timezone, one language, one technician,** as the brief specifies.
- **Development server only** (`next dev`); a production build and deployment are out of scope.
- **Booking requests appear in the dev request log as `POST /api/bookings`.** No token, name or email is in them.

## What I'd do with more time

1. Email the private link and send the 24-hour reminder.
2. Ask for the booking email before cancelling.
3. Rate-limit bookings and link lookups.
4. Test with VoiceOver on iOS Safari and TalkBack on Android, on real devices.
5. Add analytics events for the measures above, so the hypotheses become numbers.
6. Let staff add appointments: the seed is currently the only source of slots.

---

## AI assistance

- **The UI designs and the plan were drafted with Claude** (claude.ai), from ROVE's assignment.
- **Claude Code wrote most of the code and tests,** working from that brief, with me reviewing,
  running and testing it.

**Decisions I made:**
- The [three key product and design decisions](#three-key-product-and-design-decisions): open times before any
  personal details, one-tap recovery that keeps what was typed when a time is taken, and the private link as the
  booking's single source of truth.
- Keep every setting and credential out of the code: the database host, port, account and password, the token secret
  and the app ports all come from `.env` (gitignored), and `docker-compose.yml` refuses to start while any of them is
  missing. Tests generate their own random secret instead of keeping one in the repo.
- Run everything in Docker Compose with no production build, and pin every tool to its LTS release (or newest stable
  where there's no LTS), exactly.
- Check the app myself in my own browser. That's how a hydration warning and a flaky focus test were found and
  fixed. A Claude-in-Chrome pass in my browser also found a cancel dialog that could open with focus on the
  destructive button; that was fixed with a regression test.

No proprietary code is included. All names and contact details in the app and tests are fictional (`asha@example.com`).
