import { isIP } from 'node:net';
import { CommerceError } from './config.js';
import { createSharedGuard } from './shared-guard.js';

export function reply(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

export function publicError(res, error) {
  const status = error instanceof CommerceError ? error.status : 503;
  const message = status === 429 ? 'Too many requests. Please wait and try again.' : status === 400 ? 'Please check your selected size and quantity.' :
    status === 409 ? 'Availability changed. Please refresh and choose your size again.' :
    'Online purchases are temporarily unavailable. Please contact support@axonring.com for availability.';
  reply(res, status, { error: message });
}

export function checkCheckoutRequest(req, env = process.env) {
  const origins = new Set(['https://axonring.com', 'https://www.axonring.com']);
  if (env.VERCEL_ENV === 'preview' && /^[a-z0-9.-]+\.vercel\.app$/i.test(env.VERCEL_URL || '')) {
    origins.add(`https://${env.VERCEL_URL}`);
  }
  if (!origins.has(req.headers.origin)) throw new CommerceError('invalid_origin', 400);
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
    throw new CommerceError('invalid_content_type', 400);
  }
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
  catch { throw new CommerceError('invalid_body', 400); }
  if (!body || Buffer.byteLength(JSON.stringify(body)) > 8192) throw new CommerceError('invalid_body', 400);
  return { body, buyerIp: requestIp(req) };
}

export function requestIp(req) {
  // Vercel overwrites x-vercel-forwarded-for; do not use an arbitrary client
  // supplied forwarding chain on hosted deployments. Unknowns share one bucket.
  const forwarded = req.headers['x-vercel-forwarded-for'] || (!process.env.VERCEL_ENV ? req.headers['x-forwarded-for'] : undefined);
  const raw = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : (!process.env.VERCEL_ENV ? req.headers['x-real-ip'] : undefined);
  return typeof raw === 'string' && isIP(raw) ? raw : undefined;
}
export async function guardRequest(req, kind, env = process.env, fetchImpl = globalThis.fetch) {
  if (env.AXONRING_COMMERCE_ENABLED !== 'true') return;
  await createSharedGuard({ env, fetchImpl }).request(kind, requestIp(req));
}
