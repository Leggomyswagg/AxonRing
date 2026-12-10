import { createHmac, randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { CommerceError } from './config.js';

const PREFIX = 'axonring:{commerce-v1}';
const COUNT = "local g=tonumber(redis.call('GET',KEYS[1]) or '0'); local u=tonumber(redis.call('GET',KEYS[2]) or '0'); if g>=tonumber(ARGV[1]) or u>=tonumber(ARGV[2]) then return 0 end; for i=1,2 do local n=redis.call('INCR',KEYS[i]); if n==1 then redis.call('PEXPIRE',KEYS[i],60000) end end; return 1";
const COOL = "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('PEXPIRE',KEYS[1],1100) end; return 0";
const unavailable = () => new CommerceError('rate_guard_unavailable', 503);
// A complete credential pair is required. Never mix a URL from one database
// with a token from another or silently choose between conflicting pairs.
export function resolveRedisConfig(env = process.env) {
  const pairs = [
    ['AXONRING_RATE_LIMIT_REDIS_URL', 'AXONRING_RATE_LIMIT_REDIS_TOKEN'],
    ['KV_REST_API_URL', 'KV_REST_API_TOKEN'],
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
  ];
  const configured = [];
  for (const [urlKey, tokenKey] of pairs) {
    const raw = env[urlKey]?.trim(), token = env[tokenKey]?.trim();
    if (!raw && !token) continue;
    if (!raw || !token) throw unavailable();
    let url;
    try { url = new URL(raw); } catch { throw unavailable(); }
    if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.upstash\.io$/i.test(url.hostname) ||
        url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash) throw unavailable();
    configured.push({ url: url.href, token });
  }
  if (!configured.length || configured.some(p => p.url !== configured[0].url || p.token !== configured[0].token)) throw unavailable();
  return configured[0];
}
export function createSharedGuard({ env = process.env, fetchImpl = globalThis.fetch, idFactory = randomUUID, leaseWaitMs = 2500, wait = sleep, now = Date.now } = {}) {
  const { url, token } = resolveRedisConfig(env);
  async function command(args, signal) {
    try {
      const timeout = AbortSignal.timeout(2000);
      const response = await fetchImpl(url, {
        method: 'POST', headers: { Authorization: 'Bearer '+token, 'Content-Type':'application/json' },
        body: JSON.stringify(args), redirect: 'error', cache: 'no-store',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      if (!response.ok) throw unavailable();
      const body = await response.json();
      if (!body || body.error || !Object.hasOwn(body,'result')) throw unavailable();
      return body.result;
    } catch { throw unavailable(); }
  }
  return {
    async ping() {
      if (await command(['PING']) !== 'PONG') throw unavailable();
      return true;
    },
    async request(kind, ip) {
      if (!['catalog','checkout'].includes(kind)) throw unavailable();
      const key = createHmac('sha256', token).update(ip || 'unknown').digest('hex');
      const [globalMax, userMax] = kind === 'checkout' ? [30, 6] : [60, 15];
      const allowed = await command(['EVAL',COUNT,'2',PREFIX+':'+kind+':global',PREFIX+':'+kind+':'+key,String(globalMax),String(userMax)]);
      if (allowed === 0) throw new CommerceError('rate_limit',429);
      if (allowed !== 1) throw unavailable();
    },
    async cjFetch(input, init) {
      // Serialize provider calls across all instances sharing this Redis database.
      // A 15-second lease exceeds the adapter's eight-second transport timeout.
      // On transport failure leave the lease to expire rather than retry.
      const owner = idFactory(), lock = PREFIX+':cj-lease';
      const deadline = now() + leaseWaitMs;
      // Retry only lock acquisition, never an upstream request. A prior call's
      // cooldown may still be active even after the local queue grants a turn.
      for (;;) {
        if (init?.signal?.aborted) throw unavailable();
        const acquired = await command(['SET',lock,owner,'NX','PX','15000'], init?.signal);
        if (acquired === 'OK') break;
        if (acquired !== null) throw unavailable();
        const remaining = deadline - now();
        if (remaining <= 0) throw new CommerceError('supplier_busy',503);
        await wait(Math.min(200, remaining), undefined, { signal: init?.signal });
      }
      if (init?.signal?.aborted) throw unavailable();
      const response = await fetchImpl(input, init);
      // Keep a cooldown after receipt of headers. Failure to shorten the lease
      // leaves the conservative original TTL; it never permits an early start.
      const cooled = await command(['EVAL',COOL,'1',lock,owner], init?.signal);
      if (cooled !== 1) throw unavailable();
      return response;
    },
  };
}
