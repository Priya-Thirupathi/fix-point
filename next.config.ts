import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // The app only runs under `next dev` (there is no deployment), so hide the dev badge
  // to keep screen recordings clean.
  devIndicators: false,
  // Stop `next dev` from writing AGENTS.md. Agent guidance lives in CLAUDE.md, and the versions
  // are pinned on purpose, so upgrade nudges aren't wanted.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Private booking links carry their access token in the path. Keep those requests out of the
  // dev server's request log (terminal and .next/dev/logs/next-development.log).
  logging: {
    incomingRequests: { ignore: [/^\/b\//, /^\/api\/bookings\//] },
  },
  // Inside the dev container, Turbopack's native file watcher misses saves that replace the file
  // (write a temp file, rename it over the original), which vim, Emacs and JetBrains "safe write" do
  // by default. Polling every second catches every kind of save. Measured cost on this project:
  // about 4-17% of one CPU core while idle. (See also `--no-server-fast-refresh` in package.json.)
  watchOptions: { pollIntervalMs: 1000 },
  // Private booking pages: never cached, never sent as a Referer (the token is in the path), never indexed.
  // The API routes set the same Cache-Control and Referrer-Policy themselves (lib/http.ts).
  async headers() {
    return [
      {
        source: '/b/:token*',
        headers: [
          { key: 'Cache-Control', value: 'no-store' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ]
  },
}

export default nextConfig
