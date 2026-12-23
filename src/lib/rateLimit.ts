import { Ratelimit } from '@upstash/ratelimit'
import { Redis } from '@upstash/redis'

// Scans are the only paid API calls. 10/hour per IP covers retakes at a table.
const SCANS_PER_HOUR = 10
// Kept well under the global cap, so one address can't use up everyone's day
const SCANS_PER_IP_PER_DAY = 30
// The spending ceiling: per-IP limits don't stop an attacker who rotates addresses.
// A scan is usually a few cents; a Claude reply that runs to max_tokens is about 40.
const SCANS_PER_DAY = 100

interface Limiter {
  limit: (identifier: string) => Promise<{ success: boolean; reset: number; reason?: string }>
}

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number }

// Redis.fromEnv() accepts either name pair: UPSTASH_REDIS_REST_* (Upstash console)
// or KV_REST_API_* (injected by Vercel's Upstash integration).
function hasRedisCredentials(): boolean {
  return Boolean(
    (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) ||
    (process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN)
  )
}

// Returns null when Upstash isn't configured (e.g. local dev) so scanning still works.
function createLimiter(limiter: ReturnType<typeof Ratelimit.slidingWindow>, prefix: string): Limiter | null {
  if (!hasRedisCredentials()) {
    console.warn(`[rateLimit] No Upstash credentials (UPSTASH_REDIS_REST_URL/TOKEN or KV_REST_API_URL/TOKEN) — ${prefix} is not enforced`)
    return null
  }
  return new Ratelimit({ redis: Redis.fromEnv(), limiter, prefix })
}

export function createScanLimiter(): Limiter | null {
  return createLimiter(Ratelimit.slidingWindow(SCANS_PER_HOUR, '1 h'), 'checkplease:scan')
}

export function createDailyScanLimiter(): Limiter | null {
  // Fixed: a sliding window blocks until midnight anyway, while claiming slots free up sooner
  return createLimiter(Ratelimit.fixedWindow(SCANS_PER_IP_PER_DAY, '1 d'), 'checkplease:scan-day')
}

export function createGlobalScanLimiter(): Limiter | null {
  return createLimiter(Ratelimit.fixedWindow(SCANS_PER_DAY, '1 d'), 'checkplease:scan-global')
}

// One IPv6 subscriber often holds a whole /56, so limiting single addresses limits nothing
function bucket(ip: string): string {
  if (!ip.includes(':')) return ip
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i)
  if (mapped) return mapped[1]
  const [head, tail = []] = ip.split('::').map(part => part.split(':').filter(Boolean))
  const zeros = Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0')
  const [a, b, c, d] = [...head, ...zeros, ...tail].map(group => parseInt(group, 16))
  return `${[a, b, c, d & 0xff00].map(group => group.toString(16)).join(':')}::/56`
}

// Vercel sets x-forwarded-for to the real client IP, overwriting any client-supplied value.
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return bucket(forwarded || headers.get('x-real-ip') || 'unknown')
}

export async function checkRateLimit(limiter: Limiter | null, identifier: string): Promise<RateLimitResult> {
  if (!limiter) return { allowed: true }
  const { success, reset, reason } = await limiter.limit(identifier)
  // The library waves a request through when Redis is slow; a paid call must not go uncounted
  if (reason === 'timeout') throw new Error('Rate limit check timed out')
  if (success) return { allowed: true }
  return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((reset - Date.now()) / 1000)) }
}
