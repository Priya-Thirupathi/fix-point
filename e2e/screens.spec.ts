// Visual review, not a pass/fail test: captures every screen and state into test-results/screens/ so they can be
// compared with the designs. States that are hard to reach for real (loading, fully booked, server error, a
// conflict) are produced by intercepting the API in the browser. The booking-page shots need a real booking:
// that test books the last open slot and cancels it again, so the slot is released afterwards.
// Run: docker compose exec app npx playwright test e2e/screens.spec.ts
import { expect, test, type Page } from '@playwright/test'
import { cancelTrackedBookings, trackBooking } from './helpers'

const DIR = 'test-results/screens'
type Slot = { id: string; startsAt: string; endsAt: string; available: boolean }

async function shot(page: Page, name: string) {
  await page.waitForTimeout(350) // let fade-ins and the sheet animation finish
  await page.screenshot({ path: `${DIR}/${name}.png`, fullPage: false })
}

async function openSlots(page: Page): Promise<Slot[]> {
  const response = await page.request.get('/api/slots')
  return ((await response.json()) as { slots: Slot[] }).slots.filter((slot) => slot.available)
}

test.describe.configure({ mode: 'serial' })

// Hydration mismatches and runtime errors show up in the console: fail the shot run on any.
test.beforeEach(async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const problems: string[] = []
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    // Requests the test aborts or answers with an error on purpose are logged by the browser; those are expected.
    if (message.type() === 'error' && !/Failed to load resource|net::ERR_FAILED/.test(message.text())) {
      problems.push(`console: ${message.text()}`)
    }
  })
  test.info().annotations.push({ type: 'problems', description: '' })
  ;(page as Page & { problems?: string[] }).problems = problems
})

test.afterEach(async ({ page, request }) => {
  await cancelTrackedBookings(request) // first, so a failed check below can't leave a slot taken
  expect((page as Page & { problems?: string[] }).problems ?? []).toEqual([])
})

test('1 choose service', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'What can we help with?' })).toBeVisible()
  await shot(page, '01-service')
  await page.getByText('Laptop diagnosis').click()
  await shot(page, '01b-service-laptop')
})

test('2 pick a time: loading, ready, selected', async ({ page }) => {
  let release!: () => void
  const gate = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/slots', async (route) => {
    await gate
    await route.continue()
  })
  await page.goto('/book/time?service=phone-diagnosis')
  await expect(page.getByRole('status').filter({ hasText: 'Finding open times' })).toBeVisible()
  await shot(page, '02a-time-loading')
  release()
  await expect(page.getByRole('group', { name: /day|, / }).first()).toBeVisible()
  await shot(page, '02b-time-ready')
  await page.locator('label:has(input[name=slot]:not([disabled]))').nth(1).click()
  await shot(page, '02c-time-selected')
})

test('2 pick a time: fully booked and load error', async ({ page }) => {
  const slots = await openSlots(page)
  await page.route('**/api/slots', (route) =>
    route.fulfill({ json: { slots: slots.map((slot) => ({ ...slot, available: false })) } }),
  )
  await page.goto('/book/time?service=phone-diagnosis')
  await expect(page.getByText('Fully booked for now')).toBeVisible()
  await shot(page, '02d-time-full')

  await page.unroute('**/api/slots')
  await page.route('**/api/slots', (route) => route.abort())
  await page.goto('/book/time?service=phone-diagnosis')
  await expect(page.getByText("We couldn't load open times")).toBeVisible()
  await shot(page, '02e-time-error')
})

test('3 details: empty, invalid, conflict sheet, server error', async ({ page }) => {
  const slots = await openSlots(page)
  const [target, alt1, alt2] = slots
  await page.goto(`/book/details?service=phone-diagnosis&slot=${target!.id}`)
  await expect(page.getByRole('heading', { name: 'Confirm and book' })).toBeVisible()
  await shot(page, '03a-details')

  await page.getByLabel('Full name').fill('Asha Rao')
  await page.getByLabel('Email').fill('asha@example')
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText('Enter a complete email')).toBeVisible()
  await shot(page, '03b-details-invalid')

  await page.getByLabel('Email').fill('asha@example.com')
  await page.route('**/api/bookings', (route) =>
    route.fulfill({
      status: 409,
      json: { error: { code: 'SLOT_TAKEN', message: 'taken', alternatives: [alt1, alt2].filter(Boolean) } },
    }),
  )
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await shot(page, '03c-details-conflict')

  await page.keyboard.press('Escape')
  await shot(page, '03d-details-after-conflict')

  await page.unroute('**/api/bookings')
  await page.route('**/api/bookings', (route) => route.abort())
  await page.goto(`/book/details?service=phone-diagnosis&slot=${target!.id}`)
  await expect(page.getByLabel('Email')).toHaveValue('asha@example.com') // kept in sessionStorage
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText("We couldn't confirm your booking")).toBeVisible()
  await shot(page, '03e-details-server-error')
})

test('desktop: pick a time', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  await page.goto('/book/time?service=phone-diagnosis')
  await page.locator('label:has(input[name=slot]:not([disabled]))').nth(1).click()
  await shot(page, '04-desktop-time')
  await page.goto('/')
  await shot(page, '04b-desktop-service')
  await context.close()
})

test('4 and 5 booking page: confirmed, cancel dialog, cancelled, unknown link', async ({ page }) => {
  const slots = await openSlots(page)
  const slot = slots.at(-1)!
  const response = await page.request.post('/api/bookings', {
    data: {
      serviceId: 'phone-diagnosis',
      slotId: slot.id,
      name: 'Asha Rao',
      email: 'asha@example.com',
      idempotencyKey: crypto.randomUUID(),
    },
  })
  expect(response.status()).toBe(201)
  const { privateUrl } = (await response.json()) as { privateUrl: string }
  trackBooking(privateUrl) // cancelled through the UI below; tracked too, so a failed step can't leave it taken

  await page.goto(privateUrl)
  await expect(page.getByRole('heading', { name: "You're all set, Asha" })).toBeVisible()
  await shot(page, '05a-confirmed')
  await page.getByRole('button', { name: 'Copy link' }).click()
  await shot(page, '05b-confirmed-copied')
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByRole('dialog', { name: 'Cancel this booking?' })).toBeVisible()
  await shot(page, '05c-cancel-dialog')
  await page.getByRole('button', { name: 'Yes, cancel booking' }).click()
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible()
  await shot(page, '05d-cancelled')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible()

  await page.goto('/b/not-a-real-token')
  await shot(page, '05e-unknown-link')
})
