// Runs once when the Next.js server starts. The Node-only checks live in their own file so the
// Edge build of this file never sees process.exit (Next removes this branch for Edge at compile time).
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./lib/startup-checks')
  }
}
