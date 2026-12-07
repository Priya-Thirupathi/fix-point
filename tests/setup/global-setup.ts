// Runs once before all test files: bring the test database's schema up to date.
import { execFileSync } from 'node:child_process'

export default function setup() {
  try {
    execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
      env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL_TEST },
      stdio: 'pipe',
    })
  } catch (error) {
    const output = (error as { stdout?: Buffer; stderr?: Buffer }).stderr?.toString() ?? ''
    throw new Error(`prisma migrate deploy failed on the test database:\n${output}`)
  }
}
