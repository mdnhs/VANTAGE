import { runInNewContext } from 'node:vm';

import { describe, expect, it } from 'vitest';

import { bootstrapScript } from './bootstrap';
import { CONSENT_DEFAULTS, DAY_MS, encodeConsent, readConsent } from './consent';

const policy = { version: 2, months: 6 };
const SCRIPT = bootstrapScript({
  gtmId: 'GTM-TEST123',
  ga4Id: 'G-TEST123',
  policy,
});
const ID = '0b5f3c1e-1d2a-4c8b-9e7f-123456789abc';
const now = () => Math.floor(Date.now() / 1000);
const consent = (a: 0 | 1, m: 0 | 1, over: Record<string, unknown> = {}) =>
  `vantage_consent=${encodeConsent({ id: ID, v: 2, ts: now() - 60, a, m, ...over } as never)}`;

type Run = {
  window: Record<string, unknown> & { dataLayer: unknown[] };
  appended: { async?: boolean; src?: string }[];
};
function run(
  script = SCRIPT,
  {
    cookie = '',
    href = 'https://site.ie/contact?topic=repair',
    referrer = '',
    title = 'Contact | Vantage Autobody',
    timeZone = null as string | null,
  } = {},
): Run {
  const appended: Run['appended'] = [];
  const document = {
    cookie,
    referrer,
    title,
    head: { appendChild: (el: Run['appended'][number]) => appended.push(el) },
    createElement: () => ({}),
  };
  const window = {
    location: new URL(href),
    document,
  } as unknown as Run['window'];
  runInNewContext(script, {
    window,
    document,
    URL,
    Date,
    JSON,
    RegExp,
    encodeURIComponent,
    decodeURIComponent,
    // A new vm context has its own Intl, so pin the zone: unset means an unknown zone.
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: timeZone ?? '' }) }) },
  });
  return { window, appended };
}
const args = (entry: unknown) => Array.from(entry as ArrayLike<unknown>);

describe('bootstrap order', () => {
  it('sets denied defaults and ads_data_redaction first, then the page', () => {
    const { window } = run();
    const dl = window.dataLayer;
    expect(args(dl[0])).toEqual(['consent', 'default', CONSENT_DEFAULTS]);
    expect(args(dl[1])).toEqual(['set', 'ads_data_redaction', true]);
    expect(dl[2]).toEqual({
      page: {
        location: 'https://site.ie/contact',
        path: '/contact',
        title: 'Contact | Vantage Autobody',
        referrer: '',
      },
    });
    expect(dl[3]).toEqual({ ga4_measurement_id: 'G-TEST123' });
  });

  it('never sets url_passthrough and has no noscript fallback', () => {
    expect(SCRIPT).not.toContain('url_passthrough');
    expect(SCRIPT).not.toContain('noscript');
  });
});

describe('bootstrap consent', () => {
  it('loads GTM with denied defaults when there is no choice', () => {
    const { window, appended } = run();
    expect(window.__vantageConsent).toBeNull();
    expect(appended).toEqual([{ async: true, src: 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST123' }]);
    expect(window.dataLayer.map(args).find((a) => a[1] === 'default')?.[2]).toMatchObject({
      analytics_storage: 'denied',
      ad_storage: 'denied',
    });
    expect(typeof window.__vantageLoadGtm).toBe('function');
  });

  it('applies a stored analytics choice and loads GTM once', () => {
    const { window, appended } = run(SCRIPT, { cookie: consent(1, 0) });
    expect(window.__vantageConsent).toEqual({ analytics: true, marketing: false });
    const update = window.dataLayer.map(args).find((a) => a[1] === 'update');
    expect(update).toEqual([
      'consent',
      'update',
      {
        analytics_storage: 'granted',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      },
    ]);
    expect(appended).toEqual([
      {
        async: true,
        src: 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST123',
      },
    ]);
    (window.__vantageLoadGtm as () => void)();
    expect(appended).toHaveLength(1);
  });

  it('a stored rejection updates to denied and still loads GTM', () => {
    const { window, appended } = run(SCRIPT, { cookie: consent(0, 0) });
    expect(window.__vantageConsent).toEqual({ analytics: false, marketing: false });
    expect(appended).toEqual([{ async: true, src: 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST123' }]);
  });

  it('ignores a stale revision', () => {
    const { window, appended } = run(SCRIPT, {
      cookie: consent(1, 1, { v: 1 }),
    });
    expect(window.__vantageConsent).toBeNull();
    expect(appended).toEqual([{ async: true, src: 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST123' }]);
  });

  it('survives a broken cookie', () => {
    for (const cookie of [
      'vantage_consent=%E0%A4%A',
      'vantage_consent=' + encodeURIComponent('[1]'),
      'vantage_consent=' + 'x'.repeat(5000),
    ]) {
      expect(() => run(SCRIPT, { cookie })).not.toThrow();
      expect(run(SCRIPT, { cookie }).window.__vantageConsent).toBeNull();
    }
  });

  it('applies the same length, id and clock-skew guards as readConsent', () => {
    const long = consent(1, 1, { pad: 'x'.repeat(300) });
    expect(long.length).toBeGreaterThan(300);
    const stored = (cookie: string) => run(SCRIPT, { cookie }).window.__vantageConsent;
    expect(stored(consent(1, 1))).not.toBeNull();
    expect(stored(long)).toBeNull();
    expect(stored(consent(1, 1, { id: 'a'.repeat(64) }))).not.toBeNull();
    expect(stored(consent(1, 1, { id: 'a'.repeat(65) }))).toBeNull();
    expect(stored(consent(1, 1, { ts: now() + 4 * 60 }))).not.toBeNull();
    expect(stored(consent(1, 1, { ts: now() + 6 * 60 }))).toBeNull();
  });

  it('agrees with readConsent on every fixture', () => {
    const fixtures = [
      consent(1, 1),
      consent(0, 1),
      consent(1, 1, { v: 1 }),
      consent(1, 1, { ts: now() - 181 * 86_400 }),
      consent(1, 1, { ts: now() + 86_400 }),
      consent(1, 1, { a: 2 }),
      consent(1, 1, { id: '' }),
      'vantage_consent=%E0%A4%A',
      'other=1',
    ];
    for (const cookie of fixtures) {
      const raw = cookie.startsWith('vantage_consent=') ? cookie.slice('vantage_consent='.length) : undefined;
      expect(run(SCRIPT, { cookie: `a=1; ${cookie}` }).window.__vantageConsent).toEqual(
        readConsent(raw, policy, Date.now()),
      );
    }
    expect(DAY_MS).toBe(86_400_000);
  });
});

describe('bootstrap sanitising', () => {
  it('strips query and hash from the page and the referrer', () => {
    const r = run(SCRIPT, {
      href: 'https://site.ie/services/collision-repair?x=1#top',
      title: 'Collision repair | VANTAGE',
      referrer: 'https://www.google.com/search?q=car+repair',
    });
    expect(r.window.dataLayer[2]).toEqual({
      page: {
        location: 'https://site.ie/services/collision-repair',
        path: '/services/collision-repair',
        title: 'Collision repair | VANTAGE',
        referrer: 'https://www.google.com/search',
      },
    });
  });
  it('blanks protocol-relative and script referrers', () => {
    for (const referrer of ['//evil.example/x', 'javascript:alert(1)']) {
      const r = run(SCRIPT, { href: 'https://site.ie/about', referrer });
      expect(r.window.dataLayer[2]).toMatchObject({ page: { referrer: '' } });
    }
  });
});

describe('bootstrap collapse families', () => {
  it('collapses a configured path family like sanitize.ts does', () => {
    const collapse = [['/private/', '/private', 'Private']] as const;
    const script = bootstrapScript({ gtmId: null, ga4Id: null, policy, collapse });
    const r = run(script, {
      href: 'https://site.ie/Private%2Fabc?x=1',
      title: 'Secret',
      referrer: 'https://site.ie/private/zzz',
    });
    expect(r.window.dataLayer[2]).toEqual({
      page: {
        location: 'https://site.ie/private',
        path: '/private',
        title: 'Private',
        referrer: 'https://site.ie/private',
      },
    });
  });
});

describe('bootstrap safety (Review Focus 4)', () => {
  it('drops invalid IDs and escapes </script>', () => {
    const script = bootstrapScript({
      gtmId: 'GTM-A</script><script>alert(1)</script>',
      ga4Id: 'g-lower',
      policy,
    });
    expect(script.toLowerCase()).not.toMatch(/<\/script|<!--/);
    // The embedded config holds no "<" at all (the body's loops may).
    const config = script.slice(script.indexOf('var C='), script.indexOf('};') + 1);
    expect(config).not.toContain('<');
    const { window, appended } = run(script, { cookie: consent(1, 1) });
    expect(appended).toEqual([]);
    expect(window.dataLayer).not.toContainEqual({
      ga4_measurement_id: 'g-lower',
    });
  });
});

describe('bootstrap outside Europe', () => {
  it('grants consent and loads GTM for a visitor in Dhaka with no choice', () => {
    const { window, appended } = run(SCRIPT, { timeZone: 'Asia/Dhaka' });
    expect(window.__vantageConsent).toEqual({ analytics: true, marketing: true });
    const update = window.dataLayer.map(args).find((a) => a[1] === 'update');
    expect(update?.[2]).toMatchObject({ analytics_storage: 'granted', ad_storage: 'granted' });
    expect(appended).toHaveLength(1);
  });

  it('keeps European, Irish and unknown time zones denied', () => {
    for (const timeZone of ['Europe/Dublin', 'Europe/London', 'Atlantic/Canary', 'Asia/Nicosia']) {
      expect(run(SCRIPT, { timeZone }).window.__vantageConsent).toBeNull();
    }
    expect(run(SCRIPT).window.__vantageConsent).toBeNull();
  });

  it('a stored rejection beats the implied grant', () => {
    const { window } = run(SCRIPT, { cookie: consent(0, 0), timeZone: 'Asia/Dhaka' });
    expect(window.__vantageConsent).toEqual({ analytics: false, marketing: false });
  });
});
