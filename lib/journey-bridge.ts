import { journeyFeed } from './journey-feed';

export async function notifyJourney() {
  const e = typeof process !== 'undefined' ? (process.env as Record<string, string | undefined>) : {};
  if (!e.JOURNEY_SHARED_SECRET || !e.JOURNEY_URL) return { ok: false, reason: 'not_configured' };
  try {
    const feed = await journeyFeed();
    const r = await fetch(e.JOURNEY_URL + '/api/integration/ritclean', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + e.JOURNEY_SHARED_SECRET,
        ...(e.JOURNEY_SITE_TOKEN ? { 'OAI-Sites-Authorization': 'Bearer ' + e.JOURNEY_SITE_TOKEN } : {}),
      },
      body: JSON.stringify({ action: 'sync', sales: feed.sales }),
      signal: AbortSignal.timeout(20000),
    });
    return { ok: r.ok };
  } catch {
    return { ok: false, reason: 'retry_on_reconciliation' };
  }
}

export async function withJourneyLinks<T extends { sales: { id: string }[] }>(data: T) {
  const e = typeof process !== 'undefined' ? (process.env as Record<string, string | undefined>) : {};
  const secret = e.JOURNEY_SHARED_SECRET;
  if (!secret) return data;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return {
    ...data,
    sales: await Promise.all(
      data.sales.map(async (s) => {
        const bytes = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('journey-client:' + s.id));
        const token = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
        return { ...s, journeyUrl: (e.JOURNEY_URL || '') + '/diamond/' + token };
      }),
    ),
  };
}
