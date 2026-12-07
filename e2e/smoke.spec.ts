import { expect, test } from '@playwright/test'

// Proves the Docker stack end to end: browser → Next.js → Prisma → Postgres seed data.
test('home page lists both seeded services with prices', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'What can we help with?' })).toBeVisible()
  await expect(page.getByText('Phone diagnosis')).toBeVisible()
  await expect(page.getByText('₹299 · 30 min')).toBeVisible()
  await expect(page.getByText('Laptop diagnosis')).toBeVisible()
  await expect(page.getByText('₹499 · 30 min')).toBeVisible()
})
