// Imported once at server start by instrumentation.ts (Node.js runtime only).
// Refuse to start without a real TOKEN_SECRET, so a misconfigured app fails at boot
// rather than on the first booking.
import { getTokenSecret } from './env'

try {
  getTokenSecret()
} catch (error) {
  console.error(`\n[fixpoint] ${(error as Error).message}\n`)
  process.exit(1)
}
