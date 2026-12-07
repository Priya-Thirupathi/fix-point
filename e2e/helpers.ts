import { expect, type APIRequestContext, type Page } from '@playwright/test'

// Only 6 slots are seeded, so every test cancels what it booked (through the booking's own cancel API),
// leaving the slots open for the next test. Tests register each private link they create here.
const createdLinks: string[] = []

export function trackBooking(privateUrl: string) {
  createdLinks.push(new URL(privateUrl, 'http://localhost').pathname)
}

export async function cancelTrackedBookings(request: APIRequestContext) {
  for (const path of createdLinks.splice(0)) {
    const token = path.replace(/^\/b\//, '')
    const response = await request.post(`/api/bookings/${token}/cancel`)
    expect([200, 409]).toContain(response.status()) // 409: the appointment already started, nothing to free
  }
}

export type ChosenTime = { slotId: string; label: string }

/** On /book/time: wait for availability, then choose the first open time on the shown day. */
export async function chooseFirstOpenTime(page: Page): Promise<ChosenTime> {
  const radio = page.locator('input[name=slot]:not([disabled])').first()
  await expect(radio).toBeAttached()
  const slotId = (await radio.getAttribute('value'))!
  const label = page.locator(`label:has(input[name=slot][value="${slotId}"])`)
  const text = (await label.innerText()).trim()
  await label.click()
  await expect(radio).toBeChecked()
  return { slotId, label: text }
}

/** Book a slot directly through the API, as another customer would. */
export async function bookThroughApi(page: Page, slotId: string, who = { name: 'Ravi Kumar', email: 'ravi@example.com' }) {
  const response = await page.request.post('/api/bookings', {
    data: { serviceId: 'laptop-diagnosis', slotId, ...who, idempotencyKey: crypto.randomUUID() },
  })
  expect(response.status()).toBe(201)
  const body = (await response.json()) as { privateUrl: string; booking: { reference: string } }
  trackBooking(body.privateUrl)
  return body
}

export async function slotAvailability(page: Page, slotId: string): Promise<boolean | undefined> {
  const response = await page.request.get('/api/slots')
  const { slots } = (await response.json()) as { slots: Array<{ id: string; available: boolean }> }
  return slots.find((slot) => slot.id === slotId)?.available
}

/** Press Tab until the focused element matches, so a keyboard-only test doesn't depend on exact tab counts. */
export async function tabUntil(page: Page, matches: (element: Element) => boolean, maxPresses = 25) {
  const source = `(${matches.toString()})(document.activeElement)`
  for (let press = 0; press < maxPresses; press++) {
    await page.keyboard.press('Tab')
    if (await page.evaluate((code) => Boolean(document.activeElement && eval(code)), source)) return
  }
  throw new Error(`No focusable element matched after ${maxPresses} Tab presses`)
}
