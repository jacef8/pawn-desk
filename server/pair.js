/* Add a device: a signed-in device gets a 6-digit code, the new one trades it
   for the shop token. One code at a time, one use, five minutes, five tries.
   Held in memory only, so a restart simply means asking for a new code. */
import { randomInt, timingSafeEqual } from 'node:crypto';
export const LIFE = 5 * 60000, TRIES = 5;
let open = null;
const reply = (status, body) => ({ status, body });
const no = (status, code) => reply(status, { ok: false, code });

export function pairRoute({ path, method, body, env, token, now = Date.now() }) {
  if (method !== 'POST' || !env.PAWN_TOKEN) return no(404, 'not_found');
  if (path === '/pair/new') {
    if (token !== env.PAWN_TOKEN) return no(403, 'bad_token');
    const rates = body?.rates && typeof body.rates === 'object' && JSON.stringify(body.rates).length < 20000 ? body.rates : null;
    open = { code: String(randomInt(0, 1000000)).padStart(6, '0'), until: now + LIFE, left: TRIES, rates };
    return reply(200, { ok: true, code: open.code, seconds: LIFE / 1000 });
  }
  if (path !== '/pair/claim') return no(404, 'not_found');
  const given = String(body?.code || '').replace(/\D/g, '');
  if (open && now >= open.until) open = null;
  /* The answer is the same whether the code is wrong, used or never existed. */
  if (!open || given.length !== 6) return no(403, 'bad_code');
  if (!timingSafeEqual(Buffer.from(given), Buffer.from(open.code))) { if (--open.left <= 0) open = null; return no(403, 'bad_code'); }
  const { rates } = open;
  open = null;
  return reply(200, { ok: true, token: env.PAWN_TOKEN, rates });
}
