const PLACEHOLDER_PREFIX = 'replace-with'

/**
 * The secret that signs private booking links. Throws if it is missing, still the
 * .env.example placeholder, or too short to be a real `openssl rand -base64 32` value.
 */
export function getTokenSecret(): string {
  const secret = process.env.TOKEN_SECRET?.trim()
  if (!secret || secret.startsWith(PLACEHOLDER_PREFIX) || secret.length < 32) {
    throw new Error(
      'TOKEN_SECRET is missing or still the placeholder. Set it in .env to the output of `openssl rand -base64 32`.',
    )
  }
  return secret
}
