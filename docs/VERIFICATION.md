# Verification

How FixPoint was tested, with real output. **Automated** means a test in this repository that anyone can re-run.
**Scripted live check** means a one-off script run against the running app over HTTP; the commands are shown, but the
script isn't part of the test suites. **Manual** means a person, or Claude driving a real browser, did it by hand.
**Not checked** is listed at the end.

All results below are from 7 December 2026. They come from a **fresh copy of the repository** (exactly the files in
git, a newly generated `TOKEN_SECRET`, empty Docker volumes) on Linux with Docker Engine 28.1.1, unless a section
says otherwise.

On 8 December the pushed repository was cloned anonymously from GitHub and set up the same way (`.env` from
`.env.example` with two generated secrets, empty volumes): first start ran `npm ci`, both migrations and the seed
(6 open slots); typecheck clean, 50 Vitest and 17 Playwright tests passed.

---

## 1. Setup from a fresh clone

```bash
cp .env.example .env    # set TOKEN_SECRET (openssl rand -base64 32), POSTGRES_PASSWORD (openssl rand -hex 16),
                        # HOST_UID / HOST_GID
docker compose up --build
```

```
 Image fixpoint-app Built                           # 4 min 20 s with an empty Docker cache
 Volume fixpoint_pgdata Created
 Container fixpoint-db-1 Healthy
app-1  | [entrypoint] lockfile changed: npm ci
app-1  | Applying migration `20261206174314_init`
app-1  | Applying migration `20261206174316_active_booking_per_slot`
app-1  | All migrations have been successfully applied.
app-1  | [seed] 2 services, 6 new slots
app-1  | ✓ Ready in 218ms
```

The app answered on http://localhost:3000 68 seconds after the containers started (`npm ci` takes most of that).

## 2. Test suites

| Command | Result |
|---|---|
| `docker compose exec app npm run typecheck` | exit 0, no errors |
| `docker compose exec app npm test` | **48 passed** (8 files) in 4.1 s |
| `docker compose exec app npm run test:e2e` | **16 passed** in 40.1 s |

The same three commands were re-run the same day on Docker Desktop 4.101.0 for Linux (Engine 29.10.1, Compose v5.8.1),
in the development checkout rather than a fresh copy: typecheck clean, 48 passed, 16 passed.

**8 Dec, after the code-review fixes (section 10)**, in the development checkout: typecheck clean, **50 passed**
(2 new draft tests), **17 passed** (1 new lost-response test) in 48.0 s.

Vitest runs against a separate `fixpoint_test` database (`vitest.config.ts` refuses any database whose name doesn't
end in `_test`), truncated before each test. Tests call the real route handlers, so the HTTP status codes and
response bodies are what a browser would get. Playwright runs Chromium at 390×844 against the dev server.

---

## 3. Two simultaneous requests for one slot (the main invariant)

### Automated: `tests/booking-create.test.ts`

The test fires 2, and then 10, booking requests for the same slot at once (`Promise.all`), each from a different
customer with a different idempotency key. It asserts:
- exactly one 201;
- every other response is 409 `SLOT_TAKEN` with 2 alternatives that don't include the taken slot;
- exactly one `CONFIRMED` row in the database, and no other rows.

```
 ✓ two people, one slot (the main invariant) > 2 simultaneous requests: exactly one is booked, every other gets SLOT_TAKEN
 ✓ two people, one slot (the main invariant) > 10 simultaneous requests: exactly one is booked, every other gets SLOT_TAKEN
 ✓ two people, one slot (the main invariant) > offers the two nearest open times, earlier ones included, never booked ones
```

### Automated, mutation check: the test fails without the database constraint

With the partial unique index dropped from the test database, both tests fail, because every request books the slot:

```
 × 2 simultaneous requests: exactly one is booked, every other gets SLOT_TAKEN
 × 10 simultaneous requests: exactly one is booked, every other gets SLOT_TAKEN
AssertionError: expected [ { status: 201, …(3) }, …(1) ] to have a length of 1 but got 2
AssertionError: expected [ { status: 201, …(3) }, …(9) ] to have a length of 1 but got 10
```

That's the point of the design: the index, not application code, guarantees exactly one winner. With the index
restored, both pass again. Commands:
```bash
docker compose exec db psql -U fixpoint -d fixpoint_test -c 'DROP INDEX "booking_one_confirmed_per_slot"'
docker compose exec app npx vitest run tests/booking-create.test.ts -t "simultaneous requests"
# restore: TRUNCATE "Booking"; CREATE UNIQUE INDEX "booking_one_confirmed_per_slot" ON "Booking" ("slotId") WHERE "status" = 'CONFIRMED';
```

### Scripted live check: over HTTP against the running app

The script ran two `curl` POSTs to `/api/bookings` in parallel (`&` … `wait`) for the same slot, with different
customers and different keys. It then counted the confirmed rows with `psql`:

```
409  SLOT_TAKEN  alternatives offered: 2
201  booked FP-WGQD
confirmed bookings on that slot in the database: 1
```

### Automated: the same race in the browser

`e2e/booking.spec.ts › conflict` has the customer reach the details step and type a name and email; another booking
takes the same time through the API, then the customer presses Book. The test checks:
- the sheet "… was just booked" appears, and focus moves into it;
- the name and email are still in the form;
- one tap on "Book … instead" lands on the confirmation page.

---

## 4. A retried submission

### Automated: `tests/booking-create.test.ts`

```
 ✓ retries and double submits > a retried request returns the original booking and the same private link
 ✓ retries and double submits > simultaneous copies of one request create one booking and all get the same link (20 rounds)
 ✓ retries and double submits > the same key with a different body is rejected with 422
 ✓ retries and double submits > the same request with the email typed differently is still the same request
```

- **Sequential retry:** the second response is 200 with `replayed: true`, the same booking and the same private link.
- **Double-click:** 5 identical requests fire at once, repeated over 20 rounds. Each round makes exactly one booking.
  One request gets 201, the other four get 200 with the same link, and none gets 409.
- **The same key with a different body** gets 422 `IDEMPOTENCY_KEY_REUSED`.

### Automated, mutation check: the order of the checks after a conflict matters

When an insert hits a unique violation, `createBooking` first asks "does a booking with *my* key exist?" and only then
"is the slot taken?". With those two checks swapped, a double-click tells four copies of a *successful* booking that
their slot was taken:

```
 × simultaneous copies of one request create one booking and all get the same link (20 rounds)
AssertionError: expected [ 201, 409, 409, 409, 409 ] to deeply equal [ 200, 200, 200, 200, 201 ]
```

With the original order restored (checked with `diff`), it passes again.

### Automated: a lost response in the browser

`e2e/booking.spec.ts › lost response`: the first booking request reaches the server, but the test drops the response
(`connectionreset`). The test checks:
- the page shows "We couldn't confirm your booking", and the name and email are kept;
- the API reports the slot as taken, so the booking was made;
- **Try again** lands on the confirmation page with **the same private link** as the lost response, so nothing was
  booked twice.

### Automated: two lost responses with edited details, then a reload

`e2e/booking.spec.ts › lost response twice, then a reload`: every reply is dropped, though the requests reach the
server. The first request books. The customer edits their name and presses Try again: the server refuses the
changed details for the same key (422), but that answer is lost too. Then the page is reloaded. Because their own
booking now holds the time, the details page sends them back to pick a time, and the time screen re-sends the
kept details with the same key before saying anything. The test checks that this lands on **the same private
link** as the first, lost response, and that the slot is still booked once.

Mutation checks, each undone afterwards (checked with `grep`):

| Change | Result |
|---|---|
| Time screen skips the recovery check | the test fails: no confirmation page, the customer is told to pick another time |
| Browser keeps only the latest details sent (the old behaviour) | the test fails: the server refuses the edited details, and the booking stays unreachable |

### Scripted live check: over HTTP

One key, sent three times: first, then again with the email in a different case (the same request after
normalising), then with a different name and email:

```
first   : 201  replayed=False  reference=FP-MX9Y
retry   : 200  replayed=True  reference=FP-MX9Y  private link: same  (email case changed)
reused  : 422  IDEMPOTENCY_KEY_REUSED
rows with that key in the database: 1
```

### Client side: one key per booking attempt

`tests/booking-draft.test.ts` checks that the browser keeps the same key while the service and time stay the same, so
retries replay. It makes a new key when either changes, and generates v4 UUIDs the server accepts. It also checks
that every set of details sent with an unknown outcome is kept (once each), and that a stored attempt the server
would reject (a key that isn't a UUID, an unknown service) is dropped instead of being retried forever.

---

## 5. Persistence across restarts (scripted live check)

The script booked one appointment, booked and cancelled another, then restarted **both** containers
(`docker compose restart db`, then `restart app`) and read both private links again:

```
cancel before restart: 200
app answering again after restart
after restart: FP-MX9Y CONFIRMED
after restart: FP-KR7Z CANCELLED cancelledAt set
```

Data lives in the `pgdata` Docker volume. On startup the app only runs `prisma migrate deploy` and the idempotent seed,
never a reset. Only `docker compose down -v` or `npm run db:reset` wipes it.

---

## 6. Private links, and customer data in responses and logs

### Automated: `tests/booking-access.test.ts` and `tests/booking-cancel.test.ts`

```
 ✓ access through the private link > reopening the link shows the saved booking
 ✓ access through the private link > unknown and malformed tokens get the identical 404
 ✓ access through the private link > neither the booking reference nor the internal id opens a booking
 ✓ access through the private link > responses never expose internal fields, the token hash or another customer
 ✓ access through the private link > only a hash of the link is stored, never the link itself
 ✓ cancelling a booking > marks it cancelled and frees the slot for someone else
 ✓ cancelling a booking > cancelling twice is a harmless no-op
 ✓ cancelling a booking > two simultaneous cancels both succeed
 ✓ cancelling a booking > an appointment that has started can no longer be cancelled
```

The server also decides price, duration and availability:
- `ignores price fields sent by the client`: a request that adds `price: 1, pricePaise: 1, durationMin: 999,
  status: 'CANCELLED'` is still stored at the service's price (₹299 or ₹499);
- `a slot in the past → 409 SLOT_IN_PAST, nothing booked`;
- `missing or invalid fields → 400 with one message per field`.

### Scripted live check: the logs

After the live checks above, the script searched the app container's log and Next's development log for both
private tokens, both demo names and both demo emails:

```
<private token>            0 matches
<private token>            0 matches
ravi.demo@example.com      0 matches
meera.demo@example.com     0 matches
Ravi Demo                  0 matches
Meera Demo                 0 matches
```

The same logs hold 176 lines, including 17 × `POST /api/bookings` and 32 × `GET /api/slots`, so requests are logged.
Paths that carry a token (`/b/*`, `/api/bookings/<token>`) and request bodies are not. Booking pages are sent with
`Cache-Control: no-store`, `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex, nofollow`; this was checked
with `curl -I` during development (manual).

---

## 7. Accessibility and states

### Automated

| Test | What it checks |
|---|---|
| `e2e/a11y.spec.ts` (4 tests) | axe-core against WCAG 2.0–2.2 A and AA: **zero violations** on every screen and state. That covers the service, time and details screens; loading, fully booked and load error; the conflict sheet and server error; confirmed, the cancel dialog, cancelled and an unknown link; and the desktop layout. A guard fails the test if axe ran too few checks. |
| `e2e/booking.spec.ts › keyboard only` | The whole journey with the keyboard alone: arrow keys between services, Space on a time, Enter to continue, type and submit, then cancel. The cancel part checks: the dialog opens with focus on "Keep my booking"; Escape closes it and returns focus to "Cancel booking"; Shift+Tab then Enter cancels; and focus moves to the "Booking cancelled" heading. |
| `e2e/booking.spec.ts › invalid details` | Errors are linked to their fields (`aria-invalid`, `aria-describedby`), and focus moves to the first invalid field. |
| `e2e/screens.spec.ts` (6 tests) | Screenshots of all 19 states (in `docs/screens/`). Fails on any browser console error, which is how a hydration mismatch would show. |

### A bug these checks found

On 7 December, a manual pass in Chrome (below) led to a new keyboard test. That test showed the cancel dialog opened
with focus on **"Yes, cancel booking"** when the customer arrived straight from booking, without a page load:
- **Cause:** React only writes the `autofocus` attribute into server-rendered HTML, so after an in-app navigation
  `showModal()` focused the first button.
- **Fix:** the dialog now focuses "Keep my booking" itself.
- **Proof:** the test failed 3 of 3 times before the fix and passed 5 of 5 after.

The happy-path test hadn't caught it, because it reloads the page before cancelling.

---

## 8. Manual checks

**Desktop Chrome 158 on Linux, 7 December, driven with Claude in Chrome. All passed:**
- Choosing Laptop updates the price to ₹499.
- Date tiles show "3 open", "2 open" and "1 left" (amber). Choosing a time updates the summary card and enables Next,
  and the time is kept in the URL.
- Submitting empty fields shows both errors under their fields, focuses Full name, and sets `aria-invalid`.
- The email error updates as you type ("Enter a complete email, like asha@example.com").
- Name and email survive leaving the details page and coming back with Back.
- Booking shows the confirmation (Laptop, ₹499, 3:00–3:30 PM IST, reference) and clears the saved draft.
- Opening the private link in a new tab shows the saved booking. Copy link shows "Copied".
- The cancel dialog opens with focus on "Keep my booking", and a click on the backdrop closes it.
- No console errors or hydration warnings.

**Found, but not an app problem:** in that browser profile, Escape didn't close the dialogs, because the Escape
key event arrived at the page already cancelled (`defaultPrevented: true`) by another extension. The app has no
key handlers, and in a clean Chromium Escape works (covered by the keyboard-only test above). The extension's
injected frame then blocked the rest of the manual run. **The conflict, server-error and phone-width paths were not
re-checked by hand**; they're covered by the automated tests above.

---

## 9. Not checked

- **Real screen readers** (VoiceOver, TalkBack, NVDA). axe and the keyboard test cover structure, names, roles and
  focus, not how a screen reader actually reads the pages.
- **Real phones and Safari or WebKit.** All browser testing was Chromium; phone width was emulated at 390×844.
- **A human double-clicking for real.** The double-click is covered by 5 simultaneous identical requests over 20
  rounds (section 4), not by a person's mouse.
- **Docker Desktop on macOS or Windows.** The fresh-clone run was on Linux, Docker Engine 28.1.1.
- **Load, and how long a slow request takes.** The client gives up after 15 seconds and offers Try again; that
  timeout wasn't exercised against a slow server.

---

## 10. Code review before submission (8 Dec)

A code review of every staged file found 15 issues. Each one was checked against the code before changing it. All
were fixed except the README's AI-assistance line, which only the author can write.

| Finding | Fix |
|---|---|
| After a lost response, a reload or Back said "Nothing was booked for you", and booking again made a second booking | The time screen re-sends the kept details with the same key first (`lib/recover.ts`); new e2e test above |
| A second failed retry replaced the details of the request that may have booked | The browser keeps every set of details with an unknown outcome (`withUnconfirmed`) |
| With storage blocked, each Try again used a new key | The attempt is also kept in memory for the page's lifetime |
| The error page's Try again called `reset()`, which re-renders without fetching again | `retry()`, as Next 16's docs recommend |
| A lost cancel reply said "your booking is still confirmed" | "We can't confirm the cancellation. Trying again is safe." |
| The error page said "Nothing was booked or changed", also on the booking page | Neutral copy, plus its own error page for `/b/[token]` that says the link still works |
| `.ics` semicolons weren't escaped (`'\;'` is just `';'` in JavaScript), and the test had the same mistake | Fixed in both |
| A stored key that isn't a UUID failed every retry | Stored attempts are validated when loaded |
| The struck-through time said "Just booked by someone else" for a time that had started or was removed | One label per reason |
| A second failure in a row wasn't announced to screen readers | Each failure moves focus to the alert again |
| "Last checked" used the device's time zone | Shown in IST, like every other time |
| "Check again" ran again while a check was in flight, and an older answer could overwrite a newer one | Ignored while checking; only the latest answer is used |
| The Copy link button and the Edit links were under 44 px | 44 px |
| Three e2e tests didn't register the booking they made, so a failure could leave a slot taken | Registered right after booking |
