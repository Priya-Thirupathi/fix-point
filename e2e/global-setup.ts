// Playwright shares the dev database with the running app. Reset it before every run so runs are repeatable:
// this wipes bookings made by hand, and reseeds 6 open slots starting tomorrow (IST).
import { execFileSync } from 'node:child_process'

export default function globalSetup() {
  try {
    execFileSync('npm', ['run', 'db:reset'], { stdio: 'pipe' })
  } catch (error) {
    const output = (error as { stderr?: Buffer }).stderr?.toString() ?? ''
    throw new Error(`npm run db:reset failed before the e2e run:\n${output}`)
  }
}
