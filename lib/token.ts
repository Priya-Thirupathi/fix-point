// Private booking links. The token is derived from the request's idempotency key with an HMAC keyed by a
// server-only secret, so it is unguessable without TOKEN_SECRET, yet the server can rebuild it when a retried
// request is replayed. Only sha256(token) is stored, so a database leak doesn't leak working links.
import { createHash, createHmac } from 'node:crypto'
import { getTokenSecret } from './env'

// 32 HMAC bytes in base64url (no padding) are always 43 characters from this alphabet.
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

export function makeToken(idempotencyKey: string): string {
  return createHmac('sha256', getTokenSecret()).update(idempotencyKey).digest('base64url')
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

export function hashToken(token: string): string {
  return sha256Hex(token)
}

export function isWellFormedToken(token: string): boolean {
  return TOKEN_PATTERN.test(token)
}
