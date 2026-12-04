// @vitest-environment happy-dom
import { InsuranceProvider } from '@/contexts/insurance-context';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { parseGlobal } from '@/lib/content/globals';
import { sizedSrc, type PublicImage } from '@/lib/media/public-image';

import { submitContactMessage } from '@/features/contact-messages/services/api';
import { submitQuoteRequest } from '@/features/quote-requests/services/api';

import { MarketingFooter } from './footer';
import { ContactForm } from './contact-form';
import { QuoteForm } from './quote-form';
import { StitchEstimator } from './stitch-estimator';
import { StitchHeader } from './stitch-header';
import { fillCopy } from './ui/copy-template';

vi.mock('next/navigation', () => ({ usePathname: () => '/services' }));
vi.mock('@/features/contact-messages/services/api', () => ({ submitContactMessage: vi.fn() }));
vi.mock('@/lib/image-to-data-url', () => ({ imageFileToDataUrl: vi.fn(async () => 'data:image/png;base64,eA==') }));
vi.mock('@/features/quote-requests/services/api', () => ({ submitQuoteRequest: vi.fn() }));
vi.mock('@/server/services/site-settings-service', () => ({
  siteSettingsService: {
    getPublic: async () => ({
      businessName: 'Shop',
      logo: null,
      address: '1 Road',
      phone: '+353 1 234',
      phoneHref: 'tel:+3531234',
      email: 'a@b.ie',
    }),
  },
}));
const legalLinks = vi.hoisted(() => ({ list: [] as { title: string; slug: string }[] }));
vi.mock('@/server/queries/get-features', () => ({ getInsuranceEnabled: async () => false }));
vi.mock('@/server/services/legal-page-service', () => ({
  legalPageService: { listPublishedLinks: async () => legalLinks.list },
}));
const footerSocials = vi.hoisted(() => ({ list: [] as unknown[] }));
vi.mock('@/server/queries/get-setting', () => ({
  getSetting: async () => ({
    blurb: '',
    columns: [],
    contactNote: '',
    copyrightName: '',
    legalNote: '',
    legalLinks: [{ label: 'Privacy', href: '/privacy' }],
    socials: footerSocials.list,
  }),
}));
const ICON_ID = '0b1c1c52-0000-4000-8000-0000000000aa';
vi.mock('@/server/lib/media/resolve', () => ({
  loadPublicImages: async () => ({
    [ICON_ID]: {
      id: ICON_ID,
      src: '/uploads/facebook.svg',
      mimeType: 'image/svg+xml',
      width: 24,
      height: 24,
      alt: '',
      blurDataUrl: null,
      focal: { x: 0.5, y: 0.5 },
    },
  }),
}));

afterEach(cleanup);

const header = (navigation = parseGlobal('navigation', {})) =>
  render(<StitchHeader navigation={navigation} phone='+353 1 234' businessName='Shop' logo={null} />);

describe('StitchHeader insurance link', () => {
  const insuranceLinks = (enabled: boolean) => {
    render(
      <InsuranceProvider enabled={enabled}>
        <StitchHeader navigation={parseGlobal('navigation', {})} phone='+353 1 234' businessName='Shop' logo={null} />
      </InsuranceProvider>,
    );
    return within(screen.getByRole('navigation'))
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'));
  };

  it('shows the Insurance link only when the admin switches insurance on', () => {
    expect(insuranceLinks(false)).not.toContain('/insurance');
    cleanup();
    expect(insuranceLinks(true)).toContain('/insurance');
  });
});

describe('StitchHeader from navigation defaults', () => {
  it('renders the same desktop links, in order, as the old hard-coded bar', () => {
    header();
    const bar = screen.getByRole('navigation');
    const links = within(bar)
      .getAllByRole('link')
      .map((a) => [a.textContent, a.getAttribute('href')]);
    expect(links).toEqual([
      ['Home', '/'],
      ['Services', '/services'],
      ['Our Work', '/our-work'],
      ['Gallery', '/gallery'],
      ['Contact', '/contact'],
    ]);
    expect(within(bar).getByText('Services').getAttribute('aria-current')).toBe('page');
  });

  it('has no quote button in the bar', () => {
    header();
    expect(screen.queryByRole('link', { name: /Free Quote/ })).toBeNull();
  });

  it('lists mobile-only links in the mobile menu, then the wide quote button', async () => {
    header();
    fireEvent.click(screen.getByLabelText('Toggle navigation menu'));
    await screen.findByRole('link', { name: /Get a Free Quote/ });
    const menu = within(screen.getByRole('dialog')).getByRole('navigation');
    const labels = within(menu)
      .getAllByRole('link')
      .map((a) => a.textContent);
    expect(labels.slice(0, 7)).toEqual(['Home', 'Services', 'Our Work', 'Gallery', 'Contact', 'About', 'Process']);
    const wide = screen.getByRole('link', { name: /Get a Free Quote/ });
    expect(wide.getAttribute('href')).toBe('/get-a-quote');
  });

  it('sizes a logo exactly as sizedSrc', () => {
    const logo: PublicImage = {
      id: null,
      src: '/uploads/logo.png',
      mimeType: null,
      width: null,
      height: null,
      alt: '',
      blurDataUrl: null,
      focal: { x: 0.5, y: 0.5 },
    };
    render(
      <StitchHeader navigation={parseGlobal('navigation', {})} phone='+353 1 234' businessName='Shop' logo={logo} />,
    );
    const img = screen.getAllByAltText('Shop')[0]!;
    expect(decodeURIComponent(img.getAttribute('src') ?? '')).toContain(sizedSrc(logo, 'h_240'));
  });

  it('follows edited navigation', () => {
    header(
      parseGlobal('navigation', {
        links: [{ label: 'Start', href: '/' }],
      }),
    );
    expect(screen.getByRole('link', { name: 'Start' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Services' })).toBeNull();
  });
});

describe('forms from default copy', () => {
  it('quote form shows its copy on one form', () => {
    render(<QuoteForm copy={parseGlobal('quoteForm', {})} />);
    for (const text of [
      /^Your WhatsApp Number/,
      /^Upload Damage Photos \(Optional, Up to 4\)/,
      /^Describe the Damage/,
      'Send my free quote request',
      'We reply on WhatsApp with your estimate',
      'Average response time: 48 minutes',
      'No card required',
      'No-obligation & 100% free',
      'Privacy guarantee: your number and photos are used only for your quote.',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.getByPlaceholderText('+353 87 123 4567')).toBeTruthy();
    expect(screen.queryByText('Vehicle & Reg')).toBeNull();
    expect(screen.queryByPlaceholderText('name@example.ie')).toBeNull();
  });

  it('contact form shows the original copy', () => {
    render(<ContactForm services={[]} copy={parseGlobal('contactForm', {})} />);
    for (const text of ['Send an enquiry', /^First Name/, 'Service Required', 'Submit enquiry']) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.getByText('We aim to respond to all enquiries within 24 hours.')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Select a service...' })).toBeTruthy();
  });
});

describe('quote form with a business WhatsApp number', () => {
  const copy = parseGlobal('quoteForm', {});
  const chat = { location: { href: '' }, close: vi.fn(), opener: {} as unknown };
  const send = async () => {
    render(<QuoteForm copy={copy} whatsappNumber='+353 87 000 1111' />);
    fireEvent.change(screen.getByPlaceholderText(copy.placeholders.whatsapp), { target: { value: '0871234567' } });
    fireEvent.change(screen.getByLabelText(new RegExp(copy.labels.problem)), { target: { value: 'Dent & scratch' } });
    fireEvent.change(document.querySelector('input[type=file]')!, {
      target: { files: [new File(['x'], 'damage.png', { type: 'image/png' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send via WhatsApp' }));
    await waitFor(() => expect(submitQuoteRequest).toHaveBeenCalledTimes(1));
  };

  beforeEach(() => {
    vi.mocked(submitQuoteRequest).mockReset();
    chat.location.href = '';
    chat.close.mockClear();
    vi.spyOn(window, 'open').mockReturnValue(chat as unknown as Window);
  });
  afterEach(() => vi.mocked(window.open).mockRestore());

  it('has one button, which saves the quote and opens the business chat with the text', async () => {
    vi.mocked(submitQuoteRequest).mockResolvedValue({ id: 'q-1' } as never);
    await send();
    await waitFor(() => expect(chat.location.href).not.toBe(''));
    const url = new URL(chat.location.href);
    expect(url.origin + url.pathname).toBe('https://wa.me/353870001111');
    expect(url.searchParams.get('text')).toBe(
      'Hello, I would like a free quote.\nMy WhatsApp number: 0871234567\nDamage: Dent & scratch\nPhotos: 1' +
        `\nView request: ${window.location.origin}/dashboard/enquiries/quotes/q-1`,
    );
    expect(screen.queryByRole('button', { name: copy.buttons.submit })).toBeNull();
    // A way back to the chat if the browser blocked the new tab.
    expect(screen.getByRole('link', { name: 'Send via WhatsApp' }).getAttribute('href')).toBe(chat.location.href);
  });

  it('will not send until the damage is described', async () => {
    render(<QuoteForm copy={copy} whatsappNumber='+353 87 000 1111' />);
    fireEvent.change(screen.getByPlaceholderText(copy.placeholders.whatsapp), { target: { value: '0871234567' } });
    fireEvent.submit(document.querySelector('form')!);
    await screen.findByText(copy.errors.required);
    expect(submitQuoteRequest).not.toHaveBeenCalled();
    expect(window.open).not.toHaveBeenCalled();
  });

  it('sends without a photo', async () => {
    vi.mocked(submitQuoteRequest).mockResolvedValue({} as never);
    render(<QuoteForm copy={copy} whatsappNumber='+353 87 000 1111' />);
    fireEvent.change(screen.getByPlaceholderText(copy.placeholders.whatsapp), { target: { value: '0871234567' } });
    fireEvent.change(screen.getByLabelText(new RegExp(copy.labels.problem)), { target: { value: 'Dent' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send via WhatsApp' }));
    await waitFor(() => expect(chat.location.href).not.toBe(''));
    expect(vi.mocked(submitQuoteRequest).mock.calls[0]![0].photoUrls).toBeUndefined();
  });

  it('closes the new tab when the quote could not be saved', async () => {
    vi.mocked(submitQuoteRequest).mockRejectedValue(new Error('nope'));
    await send();
    await screen.findByText('nope');
    expect(chat.close).toHaveBeenCalled();
    expect(chat.location.href).toBe('');
  });
});

describe('fillCopy', () => {
  it('fills placeholders with emphasis and leaves unknown ones alone', () => {
    const { container } = render(<p>{fillCopy('Hi {name}, {nope} at {phone}.', { name: 'Ann', phone: '1' })}</p>);
    expect(container.textContent).toBe('Hi Ann, {nope} at 1.');
    expect(container.querySelectorAll('strong')).toHaveLength(2);
  });
});

describe('generate_lead from the contact form', () => {
  const fill = () => {
    render(<ContactForm services={[]} copy={parseGlobal('contactForm', {})} />);
    fireEvent.change(screen.getByLabelText(/First Name/), { target: { value: 'Pat' } });
    fireEvent.change(screen.getByLabelText(/Last Name/), { target: { value: 'Quinn' } });
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: 'pat@example.com' } });
    fireEvent.change(screen.getByLabelText(/Phone/), { target: { value: '0871234567' } });
    fireEvent.change(screen.getByLabelText(/Message/), { target: { value: 'Hello there' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit enquiry' }));
  };

  beforeEach(() => {
    vi.mocked(submitContactMessage).mockReset();
    (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  });

  it('pushes generate_lead with the same event id it posted', async () => {
    vi.mocked(submitContactMessage).mockResolvedValue({} as never);
    fill();
    await waitFor(() => expect(submitContactMessage).toHaveBeenCalledTimes(1));
    const posted = vi.mocked(submitContactMessage).mock.calls[0]![0];
    expect(posted.eventId).toMatch(/^[0-9a-f-]{36}$/);
    expect(posted.sourcePath).toBe(window.location.pathname);
    await waitFor(() => {
      const lead = (window as unknown as { dataLayer: Record<string, unknown>[] }).dataLayer.find(
        (e) => e.event === 'generate_lead',
      );
      expect(lead?.event_params).toMatchObject({
        event_id: posted.eventId,
        form_id: 'contact',
        lead_source: 'contact_form',
      });
    });
  });

  it('pushes nothing when the submit fails', async () => {
    vi.mocked(submitContactMessage).mockRejectedValue(new Error('nope'));
    fill();
    await waitFor(() => expect(submitContactMessage).toHaveBeenCalledTimes(1));
    await screen.findByText('nope');
    expect((window as unknown as { dataLayer: Record<string, unknown>[] }).dataLayer).toEqual([]);
  });
});

describe.each([['QuoteForm', 'quote']] as const)('generate_lead from %s', (_which, formId) => {
  const run = async (problem = 'Dent') => {
    const copy = parseGlobal('quoteForm', {});
    render(<QuoteForm copy={copy} />);
    fireEvent.change(screen.getByLabelText(new RegExp(copy.labels.problem)), { target: { value: problem } });
    fireEvent.change(screen.getByPlaceholderText(copy.placeholders.whatsapp), { target: { value: '0871234567' } });
    fireEvent.change(document.querySelector('input[type=file]')!, {
      target: { files: [new File(['x'], 'damage.png', { type: 'image/png' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: copy.buttons.submit }));
    await waitFor(() => expect(submitQuoteRequest).toHaveBeenCalledTimes(1));
  };

  beforeEach(() => {
    vi.mocked(submitQuoteRequest).mockReset();
    (window as unknown as { dataLayer?: unknown[] }).dataLayer = [];
  });

  it('sends what the visitor wrote about the damage', async () => {
    vi.mocked(submitQuoteRequest).mockResolvedValue({} as never);
    await run('Dent on the rear door');
    expect(vi.mocked(submitQuoteRequest).mock.calls[0]![0].description).toBe('Dent on the rear door');
  });

  it('pushes generate_lead with the posted event id', async () => {
    vi.mocked(submitQuoteRequest).mockResolvedValue({} as never);
    await run();
    const posted = vi.mocked(submitQuoteRequest).mock.calls[0]![0];
    await waitFor(() => {
      const lead = (window as unknown as { dataLayer: Record<string, unknown>[] }).dataLayer.find(
        (e) => e.event === 'generate_lead',
      );
      expect(lead?.event_params).toMatchObject({
        event_id: posted.eventId,
        form_id: formId,
        lead_source: 'quote_form',
      });
    });
  });

  it('pushes nothing when the submit fails', async () => {
    vi.mocked(submitQuoteRequest).mockRejectedValue(new Error('nope'));
    await run();
    await screen.findByText('nope');
    expect((window as unknown as { dataLayer: unknown[] }).dataLayer).toEqual([]);
  });
});

describe('MarketingFooter cookie settings slot', () => {
  const legalRow = (container: HTMLElement) => container.querySelector('a[href="/privacy"]')!.parentElement!;

  it('renders the same legal row with no slot as with a null slot', async () => {
    const without = render(await MarketingFooter({}));
    const before = legalRow(without.container).outerHTML;
    cleanup();
    const withNull = render(await MarketingFooter({ cookieSettings: null }));
    expect(legalRow(withNull.container).outerHTML).toBe(before);
    expect(before).not.toContain('data-cookie-settings');
  });

  it('renders the slot at the end of the legal row', async () => {
    const { container } = render(
      await MarketingFooter({ cookieSettings: <button data-cookie-settings>Cookie settings</button> }),
    );
    const row = legalRow(container);
    expect(row.lastElementChild?.textContent).toBe('Cookie settings');
    expect(row.querySelectorAll('a')).toHaveLength(1);
  });
});

describe('MarketingFooter social media', () => {
  afterEach(() => {
    footerSocials.list = [];
  });

  it('shows no social row when none are set', async () => {
    const { container } = render(await MarketingFooter({}));
    expect(container.querySelector('ul[aria-label="Social media"]')).toBeNull();
  });

  it('shows each profile with its uploaded icon, and a letter when there is none', async () => {
    footerSocials.list = [
      { name: 'Facebook', url: 'https://facebook.com/shop', icon: { kind: 'media', id: ICON_ID } },
      { name: 'TikTok', url: 'https://tiktok.com/@shop', icon: null },
    ];
    const { container } = render(await MarketingFooter({}));
    const links = [...container.querySelectorAll('ul[aria-label="Social media"] a')];
    expect(links.map((a) => [a.getAttribute('aria-label'), a.getAttribute('href')])).toEqual([
      ['Facebook', 'https://facebook.com/shop'],
      ['TikTok', 'https://tiktok.com/@shop'],
    ]);
    expect(links[0]!.querySelector('img')?.getAttribute('src')).toBe('/uploads/facebook.svg');
    expect(links[1]!.querySelector('img')).toBeNull();
    expect(links[1]!.textContent).toBe('T');
  });
});

describe('MarketingFooter legal pages', () => {
  afterEach(() => {
    legalLinks.list = [];
  });

  const legalHrefs = (container: HTMLElement) =>
    [...container.querySelector('a[href="/privacy"]')!.parentElement!.querySelectorAll('a')].map((a) => [
      a.textContent,
      a.getAttribute('href'),
    ]);

  it('lists published legal pages after the manual links, before the cookie slot', async () => {
    legalLinks.list = [
      { title: 'Terms of Service', slug: 'terms' },
      { title: 'Cookie Policy', slug: 'cookie-policy' },
    ];
    const { container } = render(await MarketingFooter({ cookieSettings: <button>Cookie settings</button> }));
    expect(legalHrefs(container)).toEqual([
      ['Privacy', '/privacy'],
      ['Terms of Service', '/terms'],
      ['Cookie Policy', '/cookie-policy'],
    ]);
    expect(container.querySelector('a[href="/privacy"]')!.parentElement!.lastElementChild?.textContent).toBe(
      'Cookie settings',
    );
  });

  it('shows a page once when a manual link already points at it', async () => {
    legalLinks.list = [{ title: 'Privacy Policy', slug: 'privacy' }];
    const { container } = render(await MarketingFooter({}));
    expect(container.querySelectorAll('a[href="/privacy"]')).toHaveLength(1);
    expect(container.querySelector('a[href="/privacy"]')!.textContent).toBe('Privacy Policy');
  });
});

describe('homepage quote section', () => {
  const copy = parseGlobal('quoteForm', {});
  const heading = parseGlobal('page.home', {}).quoteSection;
  const section = (over = {}) => render(<StitchEstimator copy={copy} heading={{ ...heading, ...over }} />);

  it('is the #estimator target every quote button points at', () => {
    const { container } = section();
    expect(container.querySelector('section#estimator')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: /provide the cost/i })).toBeTruthy();
  });

  it('shows the heading edited in the admin', () => {
    section({ line1: 'Edited title.', accent: 'Edited red.', subtext: 'Edited text.', eyebrow: 'Edited badge' });
    expect(screen.getByRole('heading', { level: 2, name: /Edited title\. Edited red\./ })).toBeTruthy();
    expect(screen.getByText('Edited text.')).toBeTruthy();
    expect(screen.getByText('Edited badge')).toBeTruthy();
  });

  it('asks for a WhatsApp number, the problem and photos', () => {
    section();
    expect((screen.getByLabelText(new RegExp(copy.labels.whatsapp)) as HTMLInputElement).value).toBe('');
    expect(document.querySelector('input[type=file]')).not.toBeNull();
    expect(document.querySelectorAll('form input:not([type=hidden]):not([type=file])')).toHaveLength(2); // number + honeypot
    expect(screen.getByLabelText(new RegExp(copy.labels.problem)).tagName).toBe('TEXTAREA');
  });
});
