// Automated accessibility checks (axe-core, WCAG 2.2 A/AA rules) on every screen and state.
// Automated checks catch roughly a third of issues; screen-reader testing is listed as manual in docs/VERIFICATION.md.
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { bookThroughApi, cancelTrackedBookings, chooseFirstOpenTime, trackBooking } from './helpers'

test.afterEach(async ({ request }) => {
  await cancelTrackedBookings(request)
})

async function expectNoViolations(page: Page, state: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const summary = results.violations.map((violation) => ({
    rule: violation.id,
    impact: violation.impact,
    nodes: violation.nodes.map((node) => node.target.join(' ')),
  }))
  expect(summary, `axe violations on: ${state}`).toEqual([])
  expect(results.passes.length, `axe evaluated rules on: ${state}`).toBeGreaterThan(5)
}

test('service, time and details screens', async ({ page }) => {
  await page.goto('/')
  await expectNoViolations(page, 'choose service')

  await page.goto('/book/time?service=phone-diagnosis')
  await chooseFirstOpenTime(page)
  await expectNoViolations(page, 'pick a time')

  await page.getByRole('link', { name: 'Next', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Confirm and book' })).toBeVisible()
  await expectNoViolations(page, 'details')

  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByLabel('Full name')).toBeFocused()
  await expectNoViolations(page, 'details with errors')
})

test('fully booked, load error and loading states', async ({ page }) => {
  await page.route('**/api/slots', async (route) => {
    const response = await route.fetch()
    const { slots } = (await response.json()) as { slots: Array<{ available: boolean }> }
    await route.fulfill({ json: { slots: slots.map((slot) => ({ ...slot, available: false })) } })
  })
  await page.goto('/book/time?service=phone-diagnosis')
  await expect(page.getByText('Fully booked for now')).toBeVisible()
  await expectNoViolations(page, 'fully booked')

  await page.unroute('**/api/slots')
  await page.route('**/api/slots', (route) => route.abort())
  await page.goto('/book/time?service=phone-diagnosis')
  await expect(page.getByText("We couldn't load open times")).toBeVisible()
  await expectNoViolations(page, 'slots failed to load')

  await page.unroute('**/api/slots')
  await page.route('**/api/slots', () => new Promise(() => {})) // never answers
  await page.goto('/book/time?service=phone-diagnosis')
  await expect(page.getByRole('status').filter({ hasText: 'Finding open times' })).toBeVisible()
  await expectNoViolations(page, 'loading')
})

test('conflict sheet, server error, confirmation, cancel dialog, cancelled, unknown link', async ({ page }) => {
  await page.goto('/book/time?service=phone-diagnosis')
  const chosen = await chooseFirstOpenTime(page)
  await page.getByRole('link', { name: 'Next', exact: true }).click()
  await page.getByLabel('Full name').fill('Asha Rao')
  await page.getByLabel('Email').fill('asha@example.com')
  await bookThroughApi(page, chosen.slotId)
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByRole('alertdialog')).toBeVisible()
  await page.waitForTimeout(300) // slide-up animation
  await expectNoViolations(page, 'conflict sheet')

  await page.keyboard.press('Escape')
  await page.route('**/api/bookings', (route) => route.abort())
  await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
  const next = await page.request.get('/api/slots')
  const open = ((await next.json()) as { slots: Array<{ id: string; available: boolean }> }).slots.find((s) => s.available)!
  await page.goto(`/book/details?service=phone-diagnosis&slot=${open.id}`)
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByText("We couldn't confirm your booking")).toBeVisible()
  await expectNoViolations(page, 'server error')

  await page.unroute('**/api/bookings')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: "You're all set, Asha" })).toBeVisible()
  trackBooking(page.url()) // cancelled below; tracked so a failed step can't leave the slot taken
  await expectNoViolations(page, 'confirmed')

  await page.getByRole('button', { name: 'Cancel booking' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.waitForTimeout(300)
  await expectNoViolations(page, 'cancel dialog')

  await page.getByRole('button', { name: 'Yes, cancel booking' }).click()
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible()
  await expectNoViolations(page, 'cancelled')

  await page.goto('/b/not-a-real-token')
  await expectNoViolations(page, 'unknown link')
})

test('desktop layout', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  await page.goto('/book/time?service=phone-diagnosis')
  await chooseFirstOpenTime(page)
  await expectNoViolations(page, 'desktop pick a time')
  await context.close()
})
