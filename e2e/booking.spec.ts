// The customer journey at phone width (390×844), against the real app and database.
import { expect, test } from '@playwright/test'
import { bookThroughApi, cancelTrackedBookings, chooseFirstOpenTime, slotAvailability, tabUntil, trackBooking } from './helpers'

test.describe.configure({ mode: 'serial' })

test.afterEach(async ({ request }) => {
  await cancelTrackedBookings(request)
})

test('happy path: book, reload the private link, cancel, and the time is free again', async ({ page }) => {
  // 1. Service: price and duration are shown before anything else.
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'What can we help with?' })).toBeVisible()
  await page.getByRole('button', { name: 'Continue' }).click()

  // 2. Time: availability comes before any personal details.
  await expect(page.getByRole('heading', { name: 'Select a time' })).toBeVisible()
  await expect(page.getByLabel('Full name')).toHaveCount(0)
  const chosen = await chooseFirstOpenTime(page)
  await expect(page.locator('footer [aria-live=polite]')).toContainText(chosen.label)
  await page.getByRole('link', { name: 'Next', exact: true }).click()

  // 3. Details: name and email only.
  await expect(page.getByRole('heading', { name: 'Confirm and book' })).toBeVisible()
  await expect(page.getByText('Free cancellation · No payment now')).toBeVisible()
  await page.getByLabel('Full name').fill('Asha Rao')
  await page.getByLabel('Email').fill('Asha@Example.com')
  await page.getByRole('button', { name: 'Book appointment' }).click()

  // 4. Confirmation on the private link, which survives a reload.
  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{43}$/)
  trackBooking(page.url()) // cancelled below; tracked too, so a failed step can't leave the slot taken
  await expect(page.getByRole('heading', { name: "You're all set, Asha" })).toBeVisible()
  const reference = await page.locator('dt:text("Confirmation") + dd').innerText()
  expect(reference).toMatch(/^FP-[2-9A-HJKMNP-TV-Z]{4}$/)
  expect(await slotAvailability(page, chosen.slotId)).toBe(false)

  await page.reload()
  await expect(page.getByRole('heading', { name: "You're all set, Asha" })).toBeVisible()
  await expect(page.getByText(reference)).toBeVisible()
  await expect(page.getByText(chosen.label).first()).toBeVisible()

  // 5. Cancel, with a confirmation step; the record stays on the same link.
  await page.getByRole('button', { name: 'Cancel booking' }).click()
  const dialog = page.getByRole('dialog', { name: 'Cancel this booking?' })
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Yes, cancel booking' }).click()
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeFocused()

  await page.reload()
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible()
  await expect(page.getByText('₹0')).toBeVisible()

  // The slot is released: open again in the API and bookable again in the UI.
  expect(await slotAvailability(page, chosen.slotId)).toBe(true)
  await page.goto(`/book/time?service=phone-diagnosis&slot=${chosen.slotId}`)
  const radio = page.locator(`input[name=slot][value="${chosen.slotId}"]`)
  await expect(radio).toBeEnabled()
  await expect(radio).toBeChecked()
})

test('conflict: someone else takes the time first, the sheet offers alternatives and keeps name and email', async ({ page }) => {
  await page.goto('/book/time?service=phone-diagnosis')
  const chosen = await chooseFirstOpenTime(page)
  await page.getByRole('link', { name: 'Next', exact: true }).click()
  await page.getByLabel('Full name').fill('Asha Rao')
  await page.getByLabel('Email').fill('asha@example.com')

  // Another customer books the same time while Asha is typing.
  await bookThroughApi(page, chosen.slotId)

  await page.getByRole('button', { name: 'Book appointment' }).click()
  const sheet = page.getByRole('alertdialog')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('heading')).toHaveText(`${chosen.label} was just booked`)
  await expect(sheet).toContainText('nothing was booked for you')
  // Focus moved into the sheet.
  expect(await page.evaluate(() => Boolean(document.activeElement?.closest('dialog[open]')))).toBe(true)
  // What they typed is still there behind the sheet.
  await expect(page.locator('#name')).toHaveValue('Asha Rao')
  await expect(page.locator('#email')).toHaveValue('asha@example.com')

  // One tap books the nearest open time with the same details.
  const alternative = sheet.getByRole('radio').first()
  await expect(alternative).toBeChecked()
  await sheet.getByRole('button', { name: /^Book .+ instead$/ }).click()
  await expect(page).toHaveURL(/\/b\/[A-Za-z0-9_-]{43}$/)
  await expect(page.getByRole('heading', { name: "You're all set, Asha" })).toBeVisible()
  trackBooking(page.url())
})

test('lost response: the booking was made but the reply never arrived; Try again shows it instead of booking twice', async ({ page }) => {
  await page.goto('/book/time?service=phone-diagnosis')
  const chosen = await chooseFirstOpenTime(page)
  await page.getByRole('link', { name: 'Next', exact: true }).click()
  await page.getByLabel('Full name').fill('Asha Rao')
  await page.getByLabel('Email').fill('asha@example.com')

  // Let the first request reach the server, then drop the response, like a connection cut mid-reply.
  let firstLink = ''
  await page.route('**/api/bookings', async (route) => {
    const response = await route.fetch()
    firstLink = ((await response.json()) as { privateUrl: string }).privateUrl
    await route.abort('connectionreset')
  })
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByRole('alert').filter({ hasText: "We couldn't confirm your booking" })).toBeVisible()
  await expect(page.locator('#email')).toHaveValue('asha@example.com')
  expect(await slotAvailability(page, chosen.slotId)).toBe(false) // it did book

  // Retrying reuses the idempotency key: the server returns the same booking and the same private link.
  await page.unroute('**/api/bookings')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: "You're all set, Asha" })).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(firstLink)
  trackBooking(page.url())
})

test('lost response twice, then a reload: the booking that was made is found, not booked twice', async ({ page }) => {
  await page.goto('/book/time?service=phone-diagnosis')
  const chosen = await chooseFirstOpenTime(page)
  await page.getByRole('link', { name: 'Next', exact: true }).click()
  await page.getByLabel('Full name').fill('Asha Rao')
  await page.getByLabel('Email').fill('asha@example.com')

  // Every reply is lost; the requests still reach the server. The first one books.
  let firstLink = ''
  let requests = 0
  await page.route('**/api/bookings', async (route) => {
    const response = await route.fetch()
    if (++requests === 1) firstLink = ((await response.json()) as { privateUrl: string }).privateUrl
    await route.abort('connectionreset')
  })
  await page.getByRole('button', { name: 'Book appointment' }).click()
  await expect(page.getByRole('alert').filter({ hasText: "We couldn't confirm your booking" })).toBeVisible()
  trackBooking(firstLink)

  // They fix their name and try again: the server refuses other details for the same key, but that answer is lost too.
  await page.getByLabel('Full name').fill('Asha R. Rao')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect.poll(() => requests).toBe(2)
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
  await expect(page.getByRole('alert').filter({ hasText: "We couldn't confirm your booking" })).toBeFocused()
  await page.unroute('**/api/bookings')

  // A reload sends the details page back to "pick a time", since their own booking holds this one. The time screen
  // re-sends each set of details kept with the same key and opens the booking that was made, instead of saying
  // "nothing was booked" and letting them book a second time.
  await page.reload()
  await expect(page.getByRole('heading', { name: "You're all set, Asha" })).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(firstLink)
  expect(await slotAvailability(page, chosen.slotId)).toBe(false)
})

test('keyboard only: the whole journey works without a pointer', async ({ page }) => {
  await page.goto('/')
  await tabUntil(page, (el) => el instanceof HTMLInputElement && el.name === 'service')
  await page.keyboard.press('ArrowDown') // Laptop diagnosis
  await expect(page.getByRole('radio', { name: /Laptop diagnosis/ })).toBeChecked()
  await tabUntil(page, (el) => el.textContent === 'Continue')
  await page.keyboard.press('Enter')

  await expect(page.getByRole('heading', { name: 'Select a time' })).toBeVisible()
  await tabUntil(page, (el) => el instanceof HTMLInputElement && el.name === 'slot')
  await page.keyboard.press('Space')
  await expect(page.locator('input[name=slot]:checked')).toHaveCount(1)
  await tabUntil(page, (el) => el.textContent === 'Next')
  await page.keyboard.press('Enter')

  await expect(page.getByRole('heading', { name: 'Confirm and book' })).toBeVisible()
  await tabUntil(page, (el) => el.id === 'name')
  await page.keyboard.type('Asha Rao')
  await page.keyboard.press('Tab')
  await page.keyboard.type('asha@example.com')
  await page.keyboard.press('Enter') // submits the form

  await expect(page.getByRole('heading', { name: "You're all set, Asha" })).toBeVisible()
  await expect(page.getByText('Laptop diagnosis')).toBeVisible()
  trackBooking(page.url())

  // Cancel by keyboard, straight after booking (a client-side navigation, no page load). The dialog opens on the
  // safe choice, and Escape backs out with focus returned.
  const cancelButton = page.getByRole('button', { name: 'Cancel booking' })
  const dialog = page.getByRole('dialog', { name: 'Cancel this booking?' })
  await tabUntil(page, (el) => el.textContent === 'Cancel booking')
  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('button', { name: 'Keep my booking' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(cancelButton).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(dialog.getByRole('button', { name: 'Keep my booking' })).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(dialog.getByRole('button', { name: 'Yes, cancel booking' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeFocused()
})

test('invalid details: errors are tied to their fields and focus moves to the first one', async ({ page }) => {
  await page.goto('/book/time?service=phone-diagnosis')
  await chooseFirstOpenTime(page)
  await page.getByRole('link', { name: 'Next', exact: true }).click()
  await page.getByLabel('Email').fill('asha@example')
  await page.getByRole('button', { name: 'Book appointment' }).click()

  const name = page.getByLabel('Full name')
  await expect(name).toBeFocused()
  await expect(name).toHaveAttribute('aria-invalid', 'true')
  await expect(name).toHaveAccessibleDescription('Enter your full name')
  await expect(page.getByLabel('Email')).toHaveAccessibleDescription('Enter a complete email, like asha@example.com')

  // Errors clear as each field is fixed.
  await name.fill('Asha Rao')
  await expect(name).not.toHaveAttribute('aria-invalid')
})
