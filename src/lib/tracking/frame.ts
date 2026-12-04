import type { GlobalValue } from '@/lib/content/globals';
import type { ScriptSnippet } from '@/lib/content/globals-marketing';

import type { ConsentPolicy } from './consent';

export type PublicTracking = {
  gtmId: string | null;
  ga4Id: string | null;
  pixelId: string | null;
};

export type TrackingFrame = {
  active: boolean;
  policy: ConsentPolicy;
  gtmId: string | null;
  ga4Id: string | null;
  pixelId: string | null;
  scripts: ScriptSnippet[];
};

// Decided once per render, from cached settings only.
export function trackingFrame(input: {
  consent: GlobalValue<'consent'>;
  scripts: GlobalValue<'scripts'>;
  tracking: PublicTracking;
  scriptsDisabled: boolean;
  // Appearance preview (draft mode): nothing tracks, not even necessary snippets.
  preview?: boolean;
}): TrackingFrame {
  const { consent, tracking } = input;
  if (input.preview) {
    return {
      active: false,
      policy: { version: consent.version, months: consent.reconsentMonths },
      gtmId: null,
      ga4Id: null,
      pixelId: null,
      scripts: [],
    };
  }
  const runnable = input.scriptsDisabled ? [] : input.scripts.snippets.filter((s) => s.enabled);
  const gated = runnable.some((s) => s.category !== 'necessary');
  // Adding a tracker switches the banner on by itself: the `consent.enabled` setting no longer
  // decides whether visitors can be asked, only whether anything needs asking.
  const active = Boolean(tracking.gtmId || tracking.pixelId || gated);
  return {
    active,
    policy: { version: consent.version, months: consent.reconsentMonths },
    gtmId: active ? tracking.gtmId : null,
    ga4Id: active && tracking.gtmId ? tracking.ga4Id : null,
    pixelId: active ? tracking.pixelId : null,
    scripts: active ? runnable : runnable.filter((s) => s.category === 'necessary'),
  };
}
