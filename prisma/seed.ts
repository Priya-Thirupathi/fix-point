// npm run db:seed. Safe to run repeatedly: services are upserted, and slots that already
// exist (same startsAt) are left alone. Run on a later day, it adds that day's next three days.
import { prisma } from '../lib/db'
import { SERVICES, buildSeedSlots } from './seed-data'

async function main() {
  for (const service of SERVICES) {
    await prisma.service.upsert({ where: { id: service.id }, create: service, update: service })
  }

  let created = 0
  for (const slot of buildSeedSlots(new Date())) {
    const existing = await prisma.slot.findUnique({ where: { startsAt: slot.startsAt } })
    if (!existing) {
      await prisma.slot.create({ data: slot })
      created++
    }
  }
  console.log(`[seed] ${SERVICES.length} services, ${created} new slots`)
}

main()
  .catch((error: unknown) => {
    console.error('[seed] failed:', error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
