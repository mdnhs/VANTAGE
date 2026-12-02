import { describe, expect, it } from 'vitest';

import { hasPermission, ROLE_NAMES, type RoleName } from '@/lib/auth/permissions';

import {
  activeSection,
  canOpen,
  EXTRA_LINKS,
  firstReachableHref,
  HELP_LINK,
  isActivePath,
  linkForPath,
  NAV,
  reachableLinks,
  visibleNav,
  visibleNavWith,
  type NavLink,
} from './nav';
import { permissionFor } from './route-permissions';

const ALL_WEBSITE = [
  'website-home',
  'website-services',
  'website-legal-pages',
  'website-work',
  'website-gallery',
  'website-about',
  'website-process',
  'website-contact',
];

const ALL_SETTINGS = [
  'settings-identity',
  'settings-contact',
  'settings-navigation',
  'settings-footer',
  'settings-forms',
  'settings-notifications',
  'settings-privacy',
  'settings-live-chat-ai',
  'settings-ai-assistant',
];
// globals.read only (editor, marketer, viewer): no identity, notifications, privacy.
const GLOBALS_SETTINGS = ['settings-contact', 'settings-navigation', 'settings-footer', 'settings-forms'];

// Expected sidebar tree per role, written out from the role table.
const EXPECTED: Record<string, Record<string, string[]>> = {
  owner: {
    dashboard: [],
    website: ALL_WEBSITE,
    media: [],
    enquiries: ['enquiries-quotes', 'enquiries-contacts'],
    support: [],
    seo: ['seo-overview', 'seo-defaults', 'seo-redirects'],
    marketing: ['marketing-tracking', 'marketing-consent', 'marketing-events', 'marketing-code'],
    appearance: [],
    settings: ALL_SETTINGS,
    users: [],
    activity: [],
  },
  admin: {
    dashboard: [],
    website: ALL_WEBSITE,
    media: [],
    enquiries: ['enquiries-quotes', 'enquiries-contacts'],
    support: [],
    seo: ['seo-overview', 'seo-defaults', 'seo-redirects'],
    marketing: ['marketing-tracking', 'marketing-consent', 'marketing-events'],
    appearance: [],
    settings: ALL_SETTINGS,
    users: [],
    activity: [],
  },
  editor: {
    dashboard: [],
    website: ALL_WEBSITE,
    media: [],
    seo: ['seo-overview', 'seo-defaults', 'seo-redirects'],
    settings: GLOBALS_SETTINGS,
  },
  author: { dashboard: [], website: ALL_WEBSITE, media: [] },
  marketer: {
    dashboard: [],
    website: ALL_WEBSITE,
    media: [],
    seo: ['seo-overview', 'seo-defaults', 'seo-redirects'],
    marketing: ['marketing-tracking', 'marketing-consent', 'marketing-events'],
    settings: GLOBALS_SETTINGS,
  },
  intake: { dashboard: [], enquiries: ['enquiries-quotes', 'enquiries-contacts'] },
  support: { dashboard: [], support: [] },
  viewer: {
    dashboard: [],
    website: ALL_WEBSITE,
    seo: ['seo-overview', 'seo-defaults'],
    settings: GLOBALS_SETTINGS,
  },
  user: {},
};

const rolesOf = (name: string): RoleName[] => (name === 'user' ? [] : [name as RoleName]);

describe('visibleNav', () => {
  it('covers every role plus the non-admin user', () => {
    expect(Object.keys(EXPECTED).sort()).toEqual([...ROLE_NAMES, 'user'].sort());
  });

  it.each(Object.keys(EXPECTED))('%s sees exactly the allowed items and children', (name) => {
    const tree = Object.fromEntries(visibleNav(rolesOf(name)).map((i) => [i.id, (i.children ?? []).map((c) => c.id)]));
    expect(tree).toEqual(EXPECTED[name]);
  });

  it('lists the Insurance page only when the admin switches it on', () => {
    const website = (opts?: { insurance?: boolean }) =>
      visibleNav(['owner'], opts)
        .find((i) => i.id === 'website')!
        .children!.map((c) => c.id);
    expect(website()).not.toContain('website-insurance');
    expect(website({ insurance: true })).toContain('website-insurance');
  });

  it('merges multiple roles', () => {
    const ids = visibleNav(['intake', 'marketer']).map((i) => i.id);
    expect(ids).toContain('enquiries');
    expect(ids).toContain('marketing');
  });
});

describe('any-of parents link to a child the actor can open', () => {
  const only = (key: string) => (p: unknown) =>
    Object.keys(Array.isArray(p) ? Object.assign({}, ...p) : (p as object)).includes(key);

  it('contact-only actor: Enquiries opens Contact messages, not Quote requests', () => {
    const enquiries = visibleNavWith(only('contact')).find((i) => i.id === 'enquiries')!;
    expect(enquiries.children?.map((c) => c.id)).toEqual(['enquiries-contacts']);
    expect(enquiries.href).toBe('/dashboard/enquiries/contacts');
  });

  it('keeps the registered href when its own child is openable', () => {
    expect(visibleNavWith(only('quote')).find((i) => i.id === 'enquiries')!.href).toBe('/dashboard/enquiries/quotes');
    expect(visibleNav(['owner']).find((i) => i.id === 'website')!.href).toBe('/dashboard/website/home-page');
  });
});

describe('canOpen', () => {
  it('accepts any-of permissions', () => {
    const anyOf = [{ quote: ['read' as const] }, { contact: ['read' as const] }];
    expect(canOpen(['intake'], anyOf)).toBe(true);
    expect(canOpen(['marketer'], anyOf)).toBe(false);
    expect(canOpen(['intake'], { quote: ['read'] })).toBe(true);
    expect(canOpen([], anyOf)).toBe(false);
  });
});

describe('insurance switch in the rail and search', () => {
  it('lists the Insurance page in search and the Website rail only when switched on', () => {
    const hrefs = (opts?: { insurance?: boolean }) => reachableLinks(['owner'], opts).map((l) => l.href);
    expect(hrefs()).not.toContain('/dashboard/website/insurance');
    expect(hrefs({ insurance: true })).toContain('/dashboard/website/insurance');
    const rail = (opts?: { insurance?: boolean }) =>
      activeSection('/dashboard/website/about', ['owner'], opts)?.children?.map((c) => c.href) ?? [];
    expect(rail()).not.toContain('/dashboard/website/insurance');
    expect(rail({ insurance: true })).toContain('/dashboard/website/insurance');
  });
});

describe('reachableLinks', () => {
  it('lists the AI assistant settings only for roles that can manage it', () => {
    expect(reachableLinks(['admin']).map((l) => l.href)).toContain('/dashboard/settings/ai-assistant');
    expect(reachableLinks(['owner']).map((l) => l.href)).toContain('/dashboard/settings/ai-assistant');
    expect(reachableLinks(['editor']).map((l) => l.href)).not.toContain('/dashboard/settings/ai-assistant');
  });

  it.each(Object.keys(EXPECTED))('%s never lists a link its permission denies', (name) => {
    const roles = rolesOf(name);
    const all = [...NAV.flatMap((i) => [i, ...(i.children ?? [])]), HELP_LINK, ...EXTRA_LINKS];
    for (const dest of reachableLinks(roles)) {
      const reg = all.find((l) => l.id === dest.id);
      expect(reg, dest.id).toBeDefined();
      expect(canOpen(roles, reg!.permission), `${name} ${dest.href}`).toBe(true);
    }
  });

  it('lists each href once and labels children with their section', () => {
    const links = reachableLinks(['owner']);
    const hrefs = links.map((l) => l.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(links.find((l) => l.id === 'enquiries-quotes')?.parent).toBe('Enquiries');
    expect(links.find((l) => l.id === 'account')?.parent).toBeNull();
  });

  it('gives intake only enquiries, dashboard, help and account', () => {
    expect(reachableLinks(['intake']).map((l) => l.id)).toEqual([
      'dashboard',
      'enquiries-quotes',
      'enquiries-contacts',
      'help',
      'account',
    ]);
  });
});

describe('registry vs page guard', () => {
  const leaves: NavLink[] = [
    ...NAV.flatMap((i) => (i.children ? [...i.children] : [i as NavLink])),
    HELP_LINK,
    ...EXTRA_LINKS,
  ];

  it.each(leaves.map((l) => [l.href, l] as const))('%s resolves via permissionFor', (_href, link) => {
    expect(permissionFor(link.href)).toEqual(link.permission);
  });

  it('every parent href also resolves', () => {
    for (const item of NAV) expect(() => permissionFor(item.href)).not.toThrow();
  });

  it('permissionFor agrees with hasPermission for each leaf', () => {
    for (const link of leaves) {
      for (const name of ROLE_NAMES) {
        expect(hasPermission([name], permissionFor(link.href))).toBe(hasPermission([name], link.permission));
      }
    }
  });
});

describe('linkForPath', () => {
  it('matches exact hrefs only and prefers a child over its parent', () => {
    expect(linkForPath('/dashboard/enquiries/quotes')?.id).toBe('enquiries-quotes');
    expect(linkForPath('/dashboard/seo')?.id).toBe('seo-overview');
    expect(linkForPath('/dashboard/enquiries/quotes?x=1')?.id).toBe('enquiries-quotes');
    expect(linkForPath('/dashboard/enquiries/quotes/123')).toBeUndefined();
    expect(linkForPath('/dashboard/help')?.id).toBe('help');
  });
});

describe('isActivePath', () => {
  const link = (id: string) => {
    const all = NAV.flatMap((i) => [i as NavLink, ...(i.children ?? [])]);
    return all.find((l) => l.id === id)!;
  };

  it('/dashboard is exact only', () => {
    expect(isActivePath('/dashboard', link('dashboard'))).toBe(true);
    expect(isActivePath('/dashboard/enquiries/quotes', link('dashboard'))).toBe(false);
  });

  it('deep links light the right link', () => {
    expect(isActivePath('/dashboard/website/homepage-catalogs/x/edit', link('website-home'))).toBe(true);
    expect(isActivePath('/dashboard/website/homepage-catalogs/x/edit', link('website-services'))).toBe(false);
    expect(isActivePath('/dashboard/website/testimonials/create', link('website-home'))).toBe(true);
    expect(isActivePath('/dashboard/website/services/abc/edit', link('website-services'))).toBe(true);
    expect(isActivePath('/dashboard/enquiries/quotes/123', link('enquiries-quotes'))).toBe(true);
    expect(isActivePath('/dashboard/enquiries/quotes/123', link('enquiries-contacts'))).toBe(false);
  });

  it('does not match on a shared string prefix', () => {
    expect(isActivePath('/dashboard/services-x', link('website-services'))).toBe(false);
  });

  it('the most specific sibling wins', () => {
    expect(isActivePath('/dashboard/seo', link('seo-overview'))).toBe(true);
    expect(isActivePath('/dashboard/seo/defaults', link('seo-overview'))).toBe(false);
    expect(isActivePath('/dashboard/seo/defaults', link('seo-defaults'))).toBe(true);
    expect(isActivePath('/dashboard/seo/defaults', link('seo'))).toBe(true);
  });

  it('a section is active for any of its children', () => {
    expect(isActivePath('/dashboard/enquiries/contacts/9', link('enquiries'))).toBe(true);
    expect(isActivePath('/dashboard/website/projects/create', link('website'))).toBe(true);
    expect(isActivePath('/dashboard/media', link('website'))).toBe(false);
  });
});

describe('activeSection', () => {
  it('returns the section for deep links of a multi-link section', () => {
    expect(activeSection('/dashboard/website/homepage-catalogs/x/edit', ['owner'])?.id).toBe('website');
    expect(activeSection('/dashboard/enquiries/quotes/123', ['owner'])?.id).toBe('enquiries');
    expect(activeSection('/dashboard/marketing/consent', ['owner'])?.id).toBe('marketing');
  });

  it('is undefined outside sections and for single-child views', () => {
    expect(activeSection('/dashboard', ['owner'])).toBeUndefined();
    expect(activeSection('/dashboard/media', ['owner'])).toBeUndefined();
    expect(activeSection('/dashboard/seo', ['owner'])?.id).toBe('seo');
    // viewer has two seo children, still a section; editor of one visible child is not.
    expect(activeSection('/dashboard/seo', ['viewer'])?.id).toBe('seo');
    expect(activeSection('/dashboard/website/about', ['intake'])).toBeUndefined();
  });
});

describe('firstReachableHref', () => {
  const item = (id: string) => NAV.find((i) => i.id === id)!;

  it('picks the first child the roles can open', () => {
    expect(firstReachableHref(item('website'), ['owner'])).toBe('/dashboard/website/home-page');
    expect(firstReachableHref(item('enquiries'), ['intake'])).toBe('/dashboard/enquiries/quotes');
    expect(firstReachableHref(item('marketing'), ['marketer'])).toBe('/dashboard/marketing');
  });

  it('is null when nothing is reachable', () => {
    expect(firstReachableHref(item('website'), ['intake'])).toBeNull();
    expect(firstReachableHref(item('media'), ['intake'])).toBeNull();
    expect(firstReachableHref(item('media'), ['owner'])).toBe('/dashboard/media');
  });
});

describe('settings index gate', () => {
  // /dashboard/settings is gated by globals.read; that is only the exact "may
  // open any settings page" gate while settings.read implies globals.read.
  it.each(ROLE_NAMES)('%s: settings.read implies globals.read', (role) => {
    if (hasPermission([role], { settings: ['read'] })) {
      expect(hasPermission([role], { globals: ['read'] })).toBe(true);
    }
  });

  it.each(ROLE_NAMES)('%s: opens the settings index exactly when a child is openable', (role) => {
    const children = NAV.find((i) => i.id === 'settings')!.children!;
    const anyChild = children.some((c) => canOpen([role], c.permission));
    expect(hasPermission([role], permissionFor('/dashboard/settings'))).toBe(anyChild);
  });
});
