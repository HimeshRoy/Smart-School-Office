import { NextResponse } from 'next/server';

interface Bucket {
     count: number;
     resetAt: number;
}

const buckets = new Map<string, Bucket>();

function getClientIp(request: Request): string {
     const xff = request.headers.get('x-forwarded-for');
     if (xff) return xff.split(',')[0].trim();
     return request.headers.get('x-real-ip') || 'local';
}

export function checkRateLimit(
     key: string,
     limit: number,
     windowMs: number
): { allowed: true } | { allowed: false; retryAfterSec: number } {
     const now = Date.now();

     if (buckets.size > 5000) {
          for (const [k, v] of buckets.entries()) {
               if (v.resetAt <= now) buckets.delete(k);
          }
     }

     const existing = buckets.get(key);
     if (!existing || existing.resetAt <= now) {
          buckets.set(key, { count: 1, resetAt: now + windowMs });
          return { allowed: true };
     }

     existing.count += 1;
     if (existing.count > limit) {
          const retryAfterSec = Math.max(
               1,
               Math.ceil((existing.resetAt - now) / 1000)
          );
          return { allowed: false, retryAfterSec };
     }

     return { allowed: true };
}

/**
 * Enforces a per-IP/user rate limit. Returns a 429 NextResponse if exceeded, or null if allowed.
 * For multi-region high-traffic deployments, swap the Map store for Upstash Redis.
 */
export function enforceRateLimit(
     request: Request,
     options: {
          keyPrefix: string;
          identifier?: string;
          limit: number;
          windowMs: number;
     }
): NextResponse | null {
     const id = options.identifier || getClientIp(request);
     const res = checkRateLimit(
          `${options.keyPrefix}:${id}`,
          options.limit,
          options.windowMs
     );

     if (!res.allowed) {
          return NextResponse.json(
               { error: 'Too many requests. Please wait a moment and try again.' },
               {
                    status: 429,
                    headers: { 'Retry-After': String(res.retryAfterSec) },
               }
          );
     }

     return null;
}
